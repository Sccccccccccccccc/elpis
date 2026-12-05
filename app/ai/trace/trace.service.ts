import { Inject, Injectable } from '@nestjs/common';
import type { Step } from '../runtime/runtime.types';
import { TRACE_STORE, type TraceStore } from '../store/store.interface';
import type {
  TraceCreateInput,
  TraceRecord,
  TraceStatus,
} from './trace.interface';

/**
 * Trace 旁路
 *
 * 只记录，不参与规划 / 执行决策；落盘失败只告警，不阻断 run。
 * 读接口与写接口共用同一个 TraceStore 实例。
 */
@Injectable()
export class TraceService {
  private readonly active = new Map<string, TraceRecord>();

  constructor(@Inject(TRACE_STORE) private readonly store: TraceStore) {}

  async createRun(input: TraceCreateInput): Promise<TraceRecord> {
    const record: TraceRecord = {
      runId: input.runId,
      threadId: input.threadId,
      parentRunId: input.parentRunId,
      agent: input.agent,
      input: input.input,
      output: '',
      steps: [],
      model: input.model,
      status: 'running',
      startedAt: new Date().toISOString(),
    };

    this.active.set(record.runId, record);
    await this.save(record);

    return record;
  }

  async addStep(runId: string, step: Step): Promise<void> {
    const record = this.active.get(runId);

    if (!record) {
      return;
    }

    record.steps.push(step);
    await this.save(record);
  }

  async finish(
    runId: string,
    patch: { status: TraceStatus; output?: string; error?: string },
  ): Promise<void> {
    const record = this.active.get(runId);

    if (!record) {
      return;
    }

    record.status = patch.status;

    if (patch.output !== undefined) {
      record.output = patch.output;
    }

    if (patch.error !== undefined) {
      record.error = patch.error;
    }

    record.endedAt = new Date().toISOString();
    await this.save(record);
    this.active.delete(runId);
  }

  async load(runId: string): Promise<TraceRecord | undefined> {
    const record = this.active.get(runId);

    if (record) {
      return record;
    }

    return this.store.load(runId);
  }

  private async save(record: TraceRecord): Promise<void> {
    try {
      await this.store.save(record);
    } catch (error) {
      console.warn(`[ai] trace save failed: ${this.reason(error)}`);
    }
  }

  private reason(error: unknown): string {
    return error instanceof Error && error.message
      ? error.message
      : String(error);
  }
}
