export interface LlmMessage {
  role: string;
  content: string;
}

export interface LlmRequest {
  messages: LlmMessage[];
  model?: string;
}

export interface LlmProvider {
  readonly id: string;
  chat(request: LlmRequest): Promise<string>;
  stream(request: LlmRequest): AsyncIterable<string>;
}
