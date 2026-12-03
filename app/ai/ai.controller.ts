import { randomUUID } from 'crypto';
import { Body, Controller, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { BaseController } from '../common/base/base.controller';
import { LlmGateway } from './llm/llm.gateway';

interface ChatBody {
  input?: string;
  threadId?: string;
  agent?: string;
}

@Controller('api/ai')
export class AiController extends BaseController {
  constructor(private readonly llmGateway: LlmGateway) {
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

  private readInput(body: ChatBody | undefined): string | undefined {
    return body && typeof body.input === 'string' && body.input.trim()
      ? body.input.trim()
      : undefined;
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
