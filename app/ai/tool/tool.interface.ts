import type { ModuleRef } from '@nestjs/core';

export type ToolContext = Record<string, unknown>;

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute(input: unknown, ctx: ToolContext): Promise<unknown>;
  /** builtin / mcp / rag 等来源标记，列表接口原样返回 */
  source?: string;
}

/**
 * 内置工具工厂
 *
 * 依赖由注册表在启动时从 Nest 容器拿（moduleRef），工具文件不自己 import 业务类，
 * 加一把内置工具 = 加一个 builtin/*.tool.ts + 在 builtin/index.ts 数组里加一行。
 */
export type BuiltinToolFactory = (deps: { moduleRef: ModuleRef }) => ToolDefinition;
