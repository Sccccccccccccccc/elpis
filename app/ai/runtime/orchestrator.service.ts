import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AgentScannerService } from '../agent/agent-scanner.service';
import type { AgentDefinition } from '../agent/agent.interface';
import type { LlmMessage } from '../llm/llm.interface';
import { SkillScannerService } from '../skill/skill-scanner.service';
import { ToolRegistryService } from '../tool/tool-registry.service';
import { TraceService } from '../trace/trace.service';
import { ExecutorService } from './executor.service';
import { PlannerService } from './planner.service';
import {
  AI_ERROR_CODES,
  MAX_ITERATIONS,
  RuntimeError,
  type RunOptions,
  type RunResult,
  type Step,
} from './runtime.types';

interface OpenAiToolPayload {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/**
 * run 循环
 *
 * plan → push assistant → execute → push role=tool（tool_call_id）→ 记 step；
 * 每轮 messages 都保留 assistant + tool，不用 user Observation 冒充工具结果。
 */
@Injectable()
export class OrchestratorService {
  constructor(
    private readonly agentScanner: AgentScannerService,
    private readonly skillScanner: SkillScannerService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly planner: PlannerService,
    private readonly executor: ExecutorService,
    private readonly traceService: TraceService,
  ) {}

  async run(
    agentName: string,
    input: string,
    options: RunOptions = {},
  ): Promise<RunResult> {
    const agent = this.agentScanner.get(agentName);

    if (!agent) {
      throw new RuntimeError(
        `agent not found: ${agentName}`,
        AI_ERROR_CODES.AGENT_SELECTION_FAILED,
      );
    }

    const runId = randomUUID();
    const threadId = options.threadId?.trim() || randomUUID();
    const steps: Step[] = [];
    const tools = this.buildTools(agent);
    const messages: LlmMessage[] = [];

    if (agent.prompt?.trim()) {
      messages.push({ role: 'system', content: agent.prompt });
    }

    messages.push({ role: 'user', content: this.guardrail('input', input) });

    await this.traceService.createRun({
      runId,
      threadId,
      agent: agentName,
      input,
      model: agent.model,
    });

    const recordStep = async (step: Step): Promise<void> => {
      steps.push(step);
      await this.traceService.addStep(runId, step);
      options.onStep?.(step);
    };

    try {
      for (let round = 1; round <= MAX_ITERATIONS; round += 1) {
        const plan = await this.planner.plan(messages, tools, agent.model);

        messages.push(plan.response);

        await recordStep({
          type: 'plan',
          name: plan.action === 'tool' ? (plan.toolName ?? 'tool') : 'final',
          round,
          status: 'succeeded',
          action: plan.action,
          ...(plan.toolCallId ? { toolCallId: plan.toolCallId } : {}),
        });

        if (plan.action === 'final') {
          const output = this.guardrail(
            'output',
            plan.output ?? plan.response.content,
          );

          await recordStep({
            type: 'final',
            name: 'final',
            round,
            status: 'succeeded',
            output,
          });
          await this.traceService.finish(runId, {
            status: 'succeeded',
            output,
          });

          return { runId, output, steps };
        }

        const toolName = plan.toolName ?? '';
        const toolCallId = plan.toolCallId ?? `call_${randomUUID()}`;
        const args = plan.arguments ?? {};
        const result = await this.executor.execute(toolName, args);

        messages.push({
          role: 'tool',
          tool_call_id: toolCallId,
          content: result.ok
            ? this.stringify(result.value)
            : JSON.stringify({ error: result.error }),
        });

        if (result.ok) {
          await recordStep({
            type: result.kind === 'skill' ? 'skill' : 'tool',
            name: toolName,
            round,
            status: 'succeeded',
            input: args,
            output: result.value,
            toolCallId,
          });
        } else {
          await recordStep({
            type: 'observe',
            name: toolName || 'unknown',
            round,
            status: 'failed',
            input: args,
            error: result.error,
            toolCallId,
          });
        }
      }

      throw new RuntimeError(
        `max iterations exceeded (${MAX_ITERATIONS})`,
        AI_ERROR_CODES.LIMIT_EXCEEDED,
      );
    } catch (error) {
      await this.traceService.finish(runId, {
        status: 'failed',
        output: '',
        error: this.reason(error),
      });

      throw error;
    }
  }

  /** 合并 agent.skills + agent.tools 成 OpenAI tools 数组；未注册的引用跳过 */
  private buildTools(agent: AgentDefinition): OpenAiToolPayload[] {
    const tools = new Map<string, OpenAiToolPayload>();

    for (const name of agent.skills) {
      const skill = this.skillScanner.get(name);

      if (!skill) {
        continue;
      }

      tools.set(skill.name, {
        type: 'function',
        function: {
          name: skill.name,
          description: skill.description,
          parameters: skill.inputSchema,
        },
      });
    }

    for (const name of agent.tools) {
      if (tools.has(name)) {
        continue;
      }

      const tool = this.toolRegistry.get(name);

      if (!tool) {
        continue;
      }

      tools.set(tool.name, {
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
        },
      });
    }

    return [...tools.values()];
  }

  private stringify(value: unknown): string {
    if (typeof value === 'string') {
      return value;
    }

    if (value === undefined) {
      return 'null';
    }

    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  /** Guardrail 空钩子：T11 接规则后替换 */
  private guardrail(_stage: 'input' | 'output', payload: string): string {
    return payload;
  }

  private reason(error: unknown): string {
    return error instanceof Error && error.message
      ? error.message
      : String(error);
  }
}
