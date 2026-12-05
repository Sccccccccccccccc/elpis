import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LlmGateway } from '../llm/llm.gateway';
import type {
  LlmMessage,
  LlmToolCall,
} from '../llm/llm.interface';
import type { PlanResult } from './runtime.types';

const JSON_PROTOCOL_INSTRUCTION = [
  '需要调用工具时优先使用原生 function calling。',
  '如果当前模型不支持 function calling，只输出下面两种 JSON 之一，不要输出其它文字：',
  '{"action":"tool","name":"<工具名>","arguments":{...}}',
  '{"action":"final","output":"<给用户的回答>"}',
].join('\n');

interface JsonAction {
  action?: unknown;
  name?: unknown;
  arguments?: unknown;
  output?: unknown;
}

/**
 * 规划器
 *
 * 主路径读 LlmGateway.complete() 返回的原始 assistant 消息里的 tool_calls；
 * 没有 tool_calls 时按受约束 JSON 协议解析 content，解析不出 JSON 就当作最终回答。
 */
@Injectable()
export class PlannerService {
  constructor(private readonly llmGateway: LlmGateway) {}

  async plan(
    messages: LlmMessage[],
    tools: unknown[],
    model?: string,
  ): Promise<PlanResult> {
    const response = await this.llmGateway.complete(
      this.withJsonProtocol(messages, tools),
      { model, tools },
    );
    const nativeCall = response.tool_calls?.[0];

    if (nativeCall) {
      return {
        action: 'tool',
        // 只保留本轮要执行的一个 tool_call，保证 assistant / tool 消息成对
        response: { ...response, tool_calls: [nativeCall] },
        toolCallId: nativeCall.id,
        toolName: nativeCall.function.name,
        arguments: parseArguments(nativeCall.function.arguments),
      };
    }

    const parsed = parseJsonAction(response.content);

    if (isToolAction(parsed)) {
      const toolName = parsed.name.trim();
      const args = normalizeArguments(parsed.arguments);
      const toolCallId = `call_${randomUUID()}`;
      const toolCall: LlmToolCall = {
        id: toolCallId,
        type: 'function',
        function: { name: toolName, arguments: JSON.stringify(args) },
      };

      return {
        action: 'tool',
        // JSON 兜底没有原生 tool_calls：补一条合成调用，让后续 role=tool 消息合法
        response: { ...response, tool_calls: [toolCall] },
        toolCallId,
        toolName,
        arguments: args,
      };
    }

    if (parsed && parsed.action === 'final') {
      return {
        action: 'final',
        response,
        output:
          typeof parsed.output === 'string'
            ? parsed.output
            : response.content,
      };
    }

    return { action: 'final', response, output: response.content };
  }

  /** 只有存在工具时才补 JSON 协议说明；不改调用方传入的 messages */
  private withJsonProtocol(
    messages: LlmMessage[],
    tools: unknown[],
  ): LlmMessage[] {
    if (!tools.length) {
      return messages;
    }

    const instruction: LlmMessage = {
      role: 'system',
      content: JSON_PROTOCOL_INSTRUCTION,
    };
    const firstNonSystem = messages.findIndex(
      (message) => message.role !== 'system',
    );
    const index = firstNonSystem === -1 ? messages.length : firstNonSystem;

    return [
      ...messages.slice(0, index),
      instruction,
      ...messages.slice(index),
    ];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;

    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeArguments(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) {
    return raw;
  }

  if (typeof raw === 'string' && raw.trim()) {
    return parseArguments(raw);
  }

  return {};
}

/** 容忍代码围栏与前后空白；再退一步截取第一个 { 到最后一个 } */
function parseJsonAction(content: string): JsonAction | undefined {
  const text = content.trim();

  if (!text) {
    return undefined;
  }

  const withoutFence = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const candidates = [withoutFence];
  const start = withoutFence.indexOf('{');
  const end = withoutFence.lastIndexOf('}');

  if (start > 0 || end !== withoutFence.length - 1) {
    if (start >= 0 && end > start) {
      candidates.push(withoutFence.slice(start, end + 1));
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;

      if (isRecord(parsed)) {
        return parsed;
      }
    } catch {
      // 试下一个候选
    }
  }

  return undefined;
}

function isToolAction(
  parsed: JsonAction | undefined,
): parsed is JsonAction & { name: string } {
  if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) {
    return false;
  }

  return (
    parsed.action === 'tool' ||
    (parsed.action === undefined && 'arguments' in parsed)
  );
}
