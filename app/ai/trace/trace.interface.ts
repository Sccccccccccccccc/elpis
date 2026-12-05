import type { Step } from '../runtime/runtime.types';

export type TraceStatus =
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'blocked'
  | 'cancelled';

export interface TraceCreateInput {
  runId: string;
  threadId?: string;
  parentRunId?: string;
  agent: string;
  input: string;
  model?: string;
}

/** 一次 run 的完整记录；GET /api/ai/trace/:runId 原样返回 */
export interface TraceRecord {
  runId: string;
  threadId?: string;
  parentRunId?: string;
  agent: string;
  input: string;
  output: string;
  steps: Step[];
  model?: string;
  usage?: Record<string, unknown>;
  status: TraceStatus;
  error?: string;
  guardrail?: Record<string, unknown>;
  startedAt: string;
  endedAt?: string;
}
