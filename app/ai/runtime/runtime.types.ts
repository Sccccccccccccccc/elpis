import type { LlmAssistantMessage } from '../llm/llm.interface';

export const MAX_ITERATIONS = 5;

export const AI_ERROR_CODES = {
  LLM_FAILED: 51001,
  LIMIT_EXCEEDED: 51002,
  AGENT_SELECTION_FAILED: 51003,
  STORE_UNAVAILABLE: 51004,
} as const;

export type StepType = 'plan' | 'skill' | 'tool' | 'observe' | 'final';

export type PlanAction = 'tool' | 'final';

export interface Step {
  type: StepType;
  name: string;
  round: number;
  status: 'succeeded' | 'failed';
  input?: unknown;
  output?: unknown;
  error?: string;
  action?: PlanAction;
  toolCallId?: string;
  [key: string]: unknown;
}

export interface PlanResult {
  action: PlanAction;
  /** LLM 原始 assistant 消息，供 Orchestrator 原样 push 进 messages */
  response: LlmAssistantMessage;
  toolCallId?: string;
  toolName?: string;
  arguments?: Record<string, unknown>;
  output?: string;
}

export interface RunResult {
  runId: string;
  output: string;
  steps: Step[];
}

export interface ExecuteResult {
  kind: 'skill' | 'tool' | 'unknown';
  ok: boolean;
  value?: unknown;
  error?: string;
}

export interface RunOptions {
  threadId?: string;
  onStep?: (step: Step) => void;
}

/** 运行时错误码：Controller 按 code 返回 51001 / 51002 / 51003 */
export class RuntimeError extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message);
    this.name = 'RuntimeError';
  }
}
