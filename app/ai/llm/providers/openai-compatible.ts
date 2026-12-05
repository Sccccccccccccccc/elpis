import { randomUUID } from 'crypto';
import type {
  LlmAssistantMessage,
  LlmChatOptions,
  LlmMessage,
  LlmProvider,
  LlmToolCall,
} from '../llm.interface';

export interface OpenAiCompatibleConfig {
  baseURL: string;
  apiKey: string;
  model: string;
}

interface ChatCompletionChunk {
  choices?: Array<{
    delta?: {
      content?: string | null;
    };
  }>;
}

interface ChatCompletionToolCall {
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: unknown;
  };
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: ChatCompletionToolCall[];
    };
  }>;
}

interface ParsedSseLine {
  done: boolean;
  text?: string;
}

export class OpenAiCompatibleProvider implements LlmProvider {
  private readonly baseURL: string;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: OpenAiCompatibleConfig) {
    this.baseURL = config.baseURL.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async chat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<string | AsyncIterable<string>> {
    if (options.stream) {
      return this.streamChat(messages, options);
    }

    return this.requestChat(messages, options);
  }

  async complete(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<LlmAssistantMessage> {
    const response = await this.request(messages, options, false);
    const data = (await response.json()) as ChatCompletionResponse;
    const message = data.choices?.[0]?.message;

    if (!message) {
      throw new Error('LLM response does not contain a message');
    }

    const toolCalls = this.normalizeToolCalls(message.tool_calls);

    return {
      role: 'assistant',
      content: typeof message.content === 'string' ? message.content : '',
      ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
    };
  }

  private async requestChat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<string> {
    const response = await this.request(messages, options, false);
    const data = (await response.json()) as ChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content;

    if (typeof content !== 'string') {
      throw new Error('LLM response does not contain message content');
    }

    return content;
  }

  private async *streamChat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): AsyncIterable<string> {
    const response = await this.request(messages, options, true);
    const body = response.body;

    if (!body) {
      throw new Error('LLM response does not contain a stream body');
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          const line = buffer.slice(0, newline).replace(/\r$/, '');
          buffer = buffer.slice(newline + 1);

          const parsed = this.parseSseLine(line);
          if (parsed.done) {
            return;
          }
          if (parsed.text) {
            yield parsed.text;
          }

          newline = buffer.indexOf('\n');
        }
      }

      const tail = this.parseSseLine(buffer.trim());
      if (tail.text) {
        yield tail.text;
      }
    } finally {
      reader.releaseLock();
    }
  }

  private async request(
    messages: LlmMessage[],
    options: LlmChatOptions,
    stream: boolean,
  ): Promise<Response> {
    const response = await fetch(`${this.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream,
        ...(options.tools && options.tools.length
          ? { tools: options.tools }
          : {}),
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const suffix = detail ? `: ${detail.slice(0, 300)}` : '';
      throw new Error(`LLM request failed (${response.status})${suffix}`);
    }

    return response;
  }

  private normalizeToolCalls(
    calls: ChatCompletionToolCall[] | undefined,
  ): LlmToolCall[] {
    if (!Array.isArray(calls)) {
      return [];
    }

    const toolCalls: LlmToolCall[] = [];

    for (const call of calls) {
      const name = call.function?.name;

      if (typeof name !== 'string' || !name.trim()) {
        continue;
      }

      toolCalls.push({
        id: typeof call.id === 'string' && call.id ? call.id : randomUUID(),
        type: 'function',
        function: {
          name: name.trim(),
          arguments:
            typeof call.function?.arguments === 'string'
              ? call.function.arguments
              : JSON.stringify(call.function?.arguments ?? {}),
        },
      });
    }

    return toolCalls;
  }

  private parseSseLine(line: string): ParsedSseLine {
    if (!line.startsWith('data:')) {
      return { done: false };
    }

    const payload = line.slice(5).trim();

    if (!payload) {
      return { done: false };
    }

    if (payload === '[DONE]') {
      return { done: true };
    }

    try {
      const chunk = JSON.parse(payload) as ChatCompletionChunk;
      const text = chunk.choices?.[0]?.delta?.content;

      return {
        done: false,
        text: typeof text === 'string' ? text : undefined,
      };
    } catch {
      return { done: false };
    }
  }
}
