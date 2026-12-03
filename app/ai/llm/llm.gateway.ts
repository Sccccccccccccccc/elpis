import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { resolveLlmProvider } from './internal/load-llm-config';
import type { LlmChatOptions, LlmMessage } from './llm.interface';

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
}
