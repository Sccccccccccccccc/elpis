export interface TraceStore {
  put(runId: string, record: unknown): Promise<void>;
  get(runId: string): Promise<unknown | undefined>;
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
