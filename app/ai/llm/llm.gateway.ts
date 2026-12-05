import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { resolveLlmProvider } from './internal/load-llm-config';
import type {
  LlmAssistantMessage,
  LlmChatOptions,
  LlmMessage,
} from './llm.interface';

@Injectable()
export class LlmGateway {
  constructor(private readonly configService: ConfigService) {}

  async chat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<string | AsyncIterable<string>> {
    const provider = resolveLlmProvider(this.configService, options.model);

    return provider.chat(messages, options);
  }

  /**
   * 取原始 assistant 消息，供 runtime 读 tool_calls
   *
   * Provider 没实现 complete 时退回 chat()，由 Planner 解析受约束 JSON。
   */
  async complete(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<LlmAssistantMessage> {
    const provider = resolveLlmProvider(this.configService, options.model);

    if (typeof provider.complete === 'function') {
      return provider.complete(messages, options);
    }

    const result = await provider.chat(messages, { ...options, stream: false });

    if (typeof result !== 'string') {
      throw new Error('LLM provider returned a stream for a non-stream request');
    }

    return { role: 'assistant', content: result };
  }
}
