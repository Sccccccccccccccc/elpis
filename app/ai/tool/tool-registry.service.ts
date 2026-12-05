import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { builtinTools } from './builtin';
import type { ToolDefinition } from './tool.interface';

/**
 * 工具注册表
 *
 * 只负责注册、查询和列名；工具的声明与 execute 都在各自的 tool 文件里。
 * 内置工具在启动时按 builtinTools 顺序注册，后续 RAG / MCP 拉回的 tool
 * 也调这里的 register() 进来。
 */
@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly tools = new Map<string, ToolDefinition>();

  constructor(private readonly moduleRef: ModuleRef) {}

  register(tool: ToolDefinition): void {
    const invalid = this.validate(tool);

    if (invalid) {
      throw new Error(`[ai] invalid tool: ${invalid}`);
    }

    if (this.tools.has(tool.name)) {
      throw new Error(`[ai] tool already registered: ${tool.name}`);
    }

    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): ToolDefinition[] {
    return [...this.tools.values()];
  }

  listNames(): string[] {
    return [...this.tools.keys()];
  }

  onModuleInit(): void {
    for (const factory of builtinTools) {
      this.register(factory({ moduleRef: this.moduleRef }));
    }

    const names = this.listNames();
    console.log(`[ai] tools: ${names.length ? names.join(', ') : '(none)'}`);
  }

  /** 注册表只校验形状，不认具体工具语义 */
  private validate(tool: ToolDefinition): string | undefined {
    if (!tool || typeof tool !== 'object') {
      return 'tool must be an object';
    }

    if (typeof tool.name !== 'string' || !tool.name.trim()) {
      return 'name must be a non-empty string';
    }

    if (
      typeof tool.description !== 'string' ||
      !tool.description.trim()
    ) {
      return `description of ${tool.name} must be a non-empty string`;
    }

    if (
      typeof tool.inputSchema !== 'object' ||
      tool.inputSchema === null ||
      Array.isArray(tool.inputSchema)
    ) {
      return `inputSchema of ${tool.name} must be an object`;
    }

    if (typeof tool.execute !== 'function') {
      return `execute of ${tool.name} must be a function`;
    }

    if (tool.source !== undefined && typeof tool.source !== 'string') {
      return `source of ${tool.name} must be a string`;
    }

    return undefined;
  }
}
