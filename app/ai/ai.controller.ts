import { randomUUID } from 'crypto';
import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { BaseController } from '../common/base/base.controller';
import { ConfigService } from '../config/config.service';
import { AgentScannerService } from './agent/agent-scanner.service';
import { LlmGateway } from './llm/llm.gateway';
import { OrchestratorService } from './runtime/orchestrator.service';
import { AI_ERROR_CODES } from './runtime/runtime.types';
import { SkillScannerService } from './skill/skill-scanner.service';
import type { SkillContext } from './skill/skill.interface';
import { ToolRegistryService } from './tool/tool-registry.service';
import { TraceService } from './trace/trace.service';

interface ChatBody {
  input?: string;
  threadId?: string;
  agent?: string;
}

@Controller('api/ai')
export class AiController extends BaseController {
  constructor(
    private readonly llmGateway: LlmGateway,
    private readonly skillScanner: SkillScannerService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly agentScanner: AgentScannerService,
    private readonly orchestrator: OrchestratorService,
    private readonly traceService: TraceService,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  @Post('chat')
  async chat(@Body() body: ChatBody) {
    const input = this.readInput(body);

    if (!input) {
      return this.fail('参数校验失败', 442);
    }

    const runId = randomUUID();

    try {
      const output = await this.llmGateway.chat(
        [{ role: 'user', content: input }],
        { stream: false },
      );

      if (typeof output !== 'string') {
        throw new Error('Unexpected stream response');
      }

      return this.success({ runId, output, steps: [] });
    } catch (error) {
      return this.fail(this.errorMessage(error), 51001);
    }
  }

  @Post('chat/stream')
  async chatStream(
    @Body() body: ChatBody,
    @Res() res: Response,
  ): Promise<void> {
    this.prepareSse(res);

    const input = this.readInput(body);

    if (!input) {
      this.writeEvent(res, 'error', {
        success: false,
        code: 442,
        message: '参数校验失败',
      });
      res.end();
      return;
    }

    const runId = randomUUID();
    let output = '';

    try {
      const result = await this.llmGateway.chat(
        [{ role: 'user', content: input }],
        { stream: true },
      );

      if (typeof result === 'string') {
        output = result;
        if (result) {
          this.writeEvent(res, 'delta', { text: result });
        }
      } else {
        for await (const delta of result) {
          output += delta;
          this.writeEvent(res, 'delta', { text: delta });
        }
      }

      this.writeEvent(res, 'done', { runId, output, steps: [] });
    } catch (error) {
      this.writeEvent(res, 'error', {
        success: false,
        code: 51001,
        message: this.errorMessage(error),
      });
    } finally {
      res.end();
    }
  }

  /** 按名调用一个已注册 Skill：body 原样作 input，返回 execute 结果 */
  @Post('skill/:name/invoke')
  async invokeSkill(@Param('name') name: string, @Body() body: unknown) {
    const skill = this.skillScanner.get(name);

    // 业务码 40401，不走路由层 404
    if (!skill) {
      return this.fail(`skill not found: ${name}`, 40401);
    }

    // 后续由 runtime / demo 注册代码往 ctx 里注入 services，这里只给空上下文
    const ctx: SkillContext = {};
    const result = await skill.execute(body ?? {}, ctx);

    return this.success(result);
  }

  /** 工具注册表：只回声明，不回 execute */
  @Get('tool/list')
  toolList() {
    const tools = this.toolRegistry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
      source: tool.source,
    }));

    return this.success(tools);
  }

  /** Agent 声明注册表：声明里没有执行逻辑，原样返回 */
  @Get('agent/list')
  agentList() {
    return this.success(this.agentScanner.list());
  }

  /** 跑一轮 Agent：data 恒为 { runId, output, steps } */
  @Post('agent/run')
  async agentRun(@Body() body: ChatBody) {
    const input = this.readInput(body);

    if (!input) {
      return this.fail('参数校验失败', 442);
    }

    const selection = this.selectAgent(body?.agent);

    if (!selection.name) {
      return this.fail(
        selection.error ?? 'agent selection failed',
        AI_ERROR_CODES.AGENT_SELECTION_FAILED,
      );
    }

    try {
      const result = await this.orchestrator.run(selection.name, input, {
        threadId: this.readThreadId(body),
      });

      return this.success(result);
    } catch (error) {
      return this.runtimeFailure(error);
    }
  }

  /** 同 agent/run，SSE 传输：delta / step / done，done 与 JSON 的 data 同构 */
  @Post('agent/run/stream')
  async agentRunStream(
    @Body() body: ChatBody,
    @Res() res: Response,
  ): Promise<void> {
    this.prepareSse(res);

    try {
      const input = this.readInput(body);

      if (!input) {
        this.writeEvent(res, 'error', this.fail('参数校验失败', 442));
        return;
      }

      const selection = this.selectAgent(body?.agent);

      if (!selection.name) {
        this.writeEvent(
          res,
          'error',
          this.fail(
            selection.error ?? 'agent selection failed',
            AI_ERROR_CODES.AGENT_SELECTION_FAILED,
          ),
        );
        return;
      }

      const result = await this.orchestrator.run(selection.name, input, {
        threadId: this.readThreadId(body),
        onStep: (step) => this.writeEvent(res, 'step', step),
      });

      this.writeEvent(res, 'delta', { text: result.output });
      this.writeEvent(res, 'done', result);
    } catch (error) {
      this.writeEvent(res, 'error', this.runtimeFailure(error));
    } finally {
      res.end();
    }
  }

  /** Trace 回放：只读，仍走登录 + 验签 */
  @Get('trace/:runId')
  async getTrace(@Param('runId') runId: string) {
    try {
      const record = await this.traceService.load(runId);

      if (!record) {
        return this.fail(`trace not found: ${runId}`, 40404);
      }

      return this.success(record);
    } catch {
      return this.fail(`trace not found: ${runId}`, 40404);
    }
  }

  /**
   * 选 agent：请求参数 → ai.agent.default → 唯一注册；否则 51003
   */
  private selectAgent(requested?: unknown): {
    name?: string;
    error?: string;
  } {
    const registered = this.agentScanner.listNames();
    const requestedName =
      typeof requested === 'string' ? requested.trim() : '';

    if (requestedName) {
      return registered.includes(requestedName)
        ? { name: requestedName }
        : { error: `agent not found: ${requestedName}` };
    }

    const configured = this.configService.get('ai.agent.default');
    const defaultName =
      typeof configured === 'string' ? configured.trim() : '';

    if (defaultName) {
      return registered.includes(defaultName)
        ? { name: defaultName }
        : { error: `ai.agent.default is not registered: ${defaultName}` };
    }

    if (registered.length === 1) {
      return { name: registered[0] };
    }

    return {
      error:
        registered.length === 0
          ? 'no agent registered'
          : 'multiple agents registered and ai.agent.default is not configured',
    };
  }

  private readInput(body: ChatBody | undefined): string | undefined {
    return body && typeof body.input === 'string' && body.input.trim()
      ? body.input.trim()
      : undefined;
  }

  private readThreadId(body: ChatBody | undefined): string {
    return body && typeof body.threadId === 'string' && body.threadId.trim()
      ? body.threadId.trim()
      : randomUUID();
  }

  private runtimeFailure(error: unknown) {
    const code =
      typeof (error as { code?: unknown } | undefined)?.code === 'number'
        ? (error as { code: number }).code
        : AI_ERROR_CODES.LLM_FAILED;
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'agent run failed';

    return this.fail(message, code);
  }

  private prepareSse(res: Response): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
  }

  private writeEvent(res: Response, event: string, data: unknown): void {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error && error.message
      ? error.message
      : '模型调用失败';
  }
}
