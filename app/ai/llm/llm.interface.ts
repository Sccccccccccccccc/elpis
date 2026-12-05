export interface LlmToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** assistant 发起工具调用时由框架回填，下一轮原样带回 */
  tool_calls?: LlmToolCall[];
  /** role='tool' 时必须带，对应 assistant.tool_calls[].id */
  tool_call_id?: string;
}

export interface LlmAssistantMessage extends LlmMessage {
  role: 'assistant';
}

export interface LlmChatOptions {
  model?: string;
  tools?: unknown[];
  stream?: boolean;
}

export interface LlmProvider {
  chat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<string | AsyncIterable<string>>;

  /**
   * 返回原始 assistant 消息（含 tool_calls）
   *
   * 自定义 Provider 可以不实现，Gateway 会退回 chat + 受约束 JSON 协议。
   */
  complete?(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<LlmAssistantMessage>;
}
