import type { TraceRecord } from '../trace/trace.interface';

/** Trace 驱动的唯一注入 token；换存储只改 StoreModule 里的绑定 */
export const TRACE_STORE = Symbol('TRACE_STORE');

export interface TraceStore {
  save(run: TraceRecord): Promise<void>;
  load(runId: string): Promise<TraceRecord | undefined>;
}

export interface MemoryStore {
  put(threadId: string, snapshot: unknown): Promise<void>;
  get(threadId: string): Promise<unknown | undefined>;
}

export interface VectorStore {
  put(collection: string, entries: readonly unknown[]): Promise<void>;
  query(
    collection: string,
    vector: readonly number[],
    limit: number,
  ): Promise<unknown[]>;
}
