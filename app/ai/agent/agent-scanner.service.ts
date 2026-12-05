import { Injectable, type OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';
import type { AgentDefinition } from './agent.interface';

const runtimeRequire = createRequire(__filename);

interface GlobSyncOptions {
  nodir?: boolean;
}

/** glob@7 没有自带类型声明，这里只钉用到的 sync 签名 */
const globSync = runtimeRequire('glob').sync as (
  pattern: string,
  options?: GlobSyncOptions,
) => string[];

const AGENT_FILE_SUFFIX = '.agent.js';
const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Agent 扫描与注册表
 *
 * 只认 process.cwd()/dist/agents 下的编译产物，一个文件一个 Agent、默认导出声明。
 * 声明里没有 run / execute：发现执行逻辑直接 skip，纯声明是硬约束。
 * promptFile 指向编译后的 prompt 模块（默认导出字符串），加载后填进 prompt。
 */
@Injectable()
export class AgentScannerService implements OnModuleInit {
  private readonly agents = new Map<string, AgentDefinition>();

  onModuleInit(): void {
    this.scan();

    const names = this.listNames();
    console.log(`[ai] agents: ${names.length ? names.join(', ') : '(none)'}`);
  }

  get(name: string): AgentDefinition | undefined {
    return this.agents.get(name);
  }

  list(): AgentDefinition[] {
    return [...this.agents.values()];
  }

  listNames(): string[] {
    return [...this.agents.keys()];
  }

  /** 扫 process.cwd()/dist/agents/**\/*.agent.js，按路径排序保证日志稳定 */
  private scan(): void {
    const agentsDir = path.resolve(process.cwd(), 'dist', 'agents');

    if (!fs.existsSync(agentsDir)) {
      console.warn(`[ai] 未找到 ${agentsDir}，跳过 agent 扫描`);
      return;
    }

    // glob 只认 /：Windows 的 cwd 先转 posix 再拼 pattern
    const pattern = `${agentsDir.replace(/\\/g, '/')}/**/*${AGENT_FILE_SUFFIX}`;

    for (const file of globSync(pattern, { nodir: true }).sort()) {
      this.register(file);
    }
  }

  /** 加载默认导出、校验、解析 promptFile、注册；失败只跳过当前文件 */
  private register(file: string): void {
    const source = path
      .relative(process.cwd(), file)
      .split(path.sep)
      .join('/');

    let exported: unknown;

    try {
      exported = runtimeRequire(file);
    } catch (error) {
      console.warn(`[ai] skip ${source}: ${this.reason(error)}`);
      return;
    }

    const agent = (exported as { default?: unknown } | undefined)?.default;
    const invalid = this.validate(agent);

    if (invalid) {
      console.warn(`[ai] skip ${source}: ${invalid}`);
      return;
    }

    const definition = agent as AgentDefinition;
    let resolved: AgentDefinition = definition;

    if (definition.promptFile) {
      try {
        // promptFile 优先于内联 prompt：文件是提示词的唯一真源
        resolved = {
          ...definition,
          prompt: this.loadPrompt(definition.promptFile, file),
        };
      } catch (error) {
        console.warn(`[ai] skip ${source}: ${this.reason(error)}`);
        return;
      }
    }

    if (this.agents.has(resolved.name)) {
      console.warn(
        `[ai] skip ${source}: agent "${resolved.name}" already registered`,
      );
      return;
    }

    this.agents.set(resolved.name, resolved);
    console.log(`[ai] agent ${resolved.name}`);
  }

  /** 校验声明字段；纯声明硬约束：出现 run / execute 即跳过 */
  private validate(agent: unknown): string | undefined {
    if (!agent || typeof agent !== 'object' || Array.isArray(agent)) {
      return 'default export is not an object';
    }

    const candidate = agent as Record<string, unknown>;

    if (typeof candidate.name !== 'string' || !candidate.name.trim()) {
      return 'name must be a non-empty string';
    }

    if (!KEBAB_CASE.test(candidate.name)) {
      return `name "${candidate.name}" must be kebab-case`;
    }

    if (!this.isStringArray(candidate.skills)) {
      return 'skills must be an array of strings';
    }

    if (!this.isStringArray(candidate.tools)) {
      return 'tools must be an array of strings';
    }

    if (
      candidate.prompt !== undefined &&
      (typeof candidate.prompt !== 'string' || !candidate.prompt.trim())
    ) {
      return 'prompt must be a non-empty string';
    }

    if (
      candidate.promptFile !== undefined &&
      (typeof candidate.promptFile !== 'string' ||
        !candidate.promptFile.trim())
    ) {
      return 'promptFile must be a non-empty string';
    }

    if (
      candidate.model !== undefined &&
      (typeof candidate.model !== 'string' || !candidate.model.trim())
    ) {
      return 'model must be a non-empty string';
    }

    if ('run' in candidate) {
      return 'agent must be declaration only (found run)';
    }

    if ('execute' in candidate) {
      return 'agent must be declaration only (found execute)';
    }

    return undefined;
  }

  /** 加载 prompt 模块：默认导出（或 module.exports）必须是字符串 */
  private loadPrompt(promptFile: string, agentFile: string): string {
    const file = this.resolvePromptFile(promptFile, agentFile);
    const exported = runtimeRequire(file);
    const prompt =
      typeof exported === 'string'
        ? exported
        : (exported as { default?: unknown } | undefined)?.default;

    if (typeof prompt !== 'string' || !prompt.trim()) {
      throw new Error(
        `promptFile must export a non-empty string: ${promptFile}`,
      );
    }

    return prompt;
  }

  /** promptFile 先按 cwd 找，再按 agent 文件所在目录找；无扩展名时补 .js */
  private resolvePromptFile(promptFile: string, agentFile: string): string {
    const candidates = path.isAbsolute(promptFile)
      ? [promptFile]
      : [
          path.resolve(process.cwd(), promptFile),
          path.resolve(path.dirname(agentFile), promptFile),
        ];

    for (const candidate of candidates) {
      for (const file of this.withJsExtension(candidate)) {
        if (fs.existsSync(file)) {
          return file;
        }
      }
    }

    throw new Error(`promptFile not found: ${promptFile}`);
  }

  private withJsExtension(file: string): string[] {
    return file.endsWith('.js') ? [file] : [file, `${file}.js`];
  }

  private isStringArray(value: unknown): value is string[] {
    return (
      Array.isArray(value) && value.every((item) => typeof item === 'string')
    );
  }

  private reason(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    const firstLine = message.split('\n')[0].trim();

    return firstLine || 'unknown error';
  }
}
