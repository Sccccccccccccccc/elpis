import { Injectable, type OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';
import type { SkillDefinition } from './skill.interface';

const runtimeRequire = createRequire(__filename);

interface GlobSyncOptions {
  nodir?: boolean;
}

/**
 * glob@7 没有自带类型声明，这里只钉用到的 sync 签名：
 * 传绝对 pattern，返回匹配到的文件路径（默认排序不保证稳定，调用方自己排）。
 */
const globSync = runtimeRequire('glob').sync as (
  pattern: string,
  options?: GlobSyncOptions,
) => string[];

/** 业务仓 Skill 编译产物后缀：dist/skills/**\/*.skill.js */
const SKILL_FILE_SUFFIX = '.skill.js';

/** OpenAI function calling 的单个 tool 声明 */
interface SkillToolPayload {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

/**
 * Skill 扫描与注册表
 *
 * 只认 process.cwd()/dist/skills 下的编译产物，不扫源码、不 import demo 的业务类。
 * 约定一个文件一个 Skill、默认导出 SkillDefinition；坏文件只打 skip 日志，不炸启动。
 */
@Injectable()
export class SkillScannerService implements OnModuleInit {
  private readonly skills = new Map<string, SkillDefinition>();

  onModuleInit(): void {
    this.scan();

    const names = [...this.skills.keys()];
    console.log(`[ai] skills: ${names.length ? names.join(', ') : '(none)'}`);

    // 本节只打印，不发送：让人肉眼看见「发给模型的声明长什么样」
    console.log(`[ai] tools payload: ${JSON.stringify(this.toToolsPayload())}`);
  }

  /** 按名字取 Skill；未注册返回 undefined，由调用方决定业务错误码 */
  get(name: string): SkillDefinition | undefined {
    return this.skills.get(name);
  }

  /**
   * 已注册 Skill → OpenAI function calling 的 tools 数组
   *
   * execute 不进去，模型只看到 name / description / inputSchema（作为 parameters）。
   */
  toToolsPayload(): SkillToolPayload[] {
    return [...this.skills.values()].map((skill) => ({
      type: 'function',
      function: {
        name: skill.name,
        description: skill.description,
        parameters: skill.inputSchema,
      },
    }));
  }

  /** 扫 process.cwd()/dist/skills/**\/*.skill.js，按路径排序保证日志稳定 */
  private scan(): void {
    const skillsDir = path.resolve(process.cwd(), 'dist', 'skills');

    if (!fs.existsSync(skillsDir)) {
      console.warn(`[ai] 未找到 ${skillsDir}，跳过 skill 扫描`);
      return;
    }

    // glob 只认 /：Windows 的 cwd 先转 posix 再拼 pattern
    const pattern = `${skillsDir.replace(/\\/g, '/')}/**/*${SKILL_FILE_SUFFIX}`;

    for (const file of globSync(pattern, { nodir: true }).sort()) {
      this.register(file);
    }
  }

  /** 加载默认导出、校验、注册；任何一步失败都只跳过当前文件 */
  private register(file: string): void {
    const source = path.relative(process.cwd(), file).split(path.sep).join('/');

    let exported: unknown;

    try {
      exported = runtimeRequire(file);
    } catch (error) {
      console.warn(`[ai] skip ${source}: ${this.reason(error)}`);
      return;
    }

    // 约定只认默认导出；具名导出不参与注册
    const skill = (exported as { default?: unknown } | undefined)?.default;
    const invalid = this.validate(skill);

    if (invalid) {
      console.warn(`[ai] skip ${source}: ${invalid}`);
      return;
    }

    const definition = skill as SkillDefinition;

    if (this.skills.has(definition.name)) {
      console.warn(
        `[ai] skip ${source}: skill "${definition.name}" already registered`,
      );
      return;
    }

    this.skills.set(definition.name, definition);
    console.log(`[ai] skill ${definition.name}`);
  }

  /** 校验 name / description / inputSchema / execute 四个字段，返回失败原因 */
  private validate(skill: unknown): string | undefined {
    if (!skill || typeof skill !== 'object') {
      return 'default export is not an object';
    }

    const candidate = skill as Partial<SkillDefinition>;

    if (typeof candidate.name !== 'string' || !candidate.name.trim()) {
      return 'name must be a non-empty string';
    }

    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(candidate.name)) {
      return `name "${candidate.name}" must be kebab-case`;
    }

    if (
      typeof candidate.description !== 'string' ||
      !candidate.description.trim()
    ) {
      return 'description must be a non-empty string';
    }

    if (
      typeof candidate.inputSchema !== 'object' ||
      candidate.inputSchema === null ||
      Array.isArray(candidate.inputSchema)
    ) {
      return 'inputSchema must be an object';
    }

    if (typeof candidate.execute !== 'function') {
      return 'execute must be a function';
    }

    return undefined;
  }

  private reason(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    const firstLine = message.split('\n')[0].trim();

    // require 失败的原因可能带多行 require stack，只留首行
    return firstLine || 'unknown error';
  }
}
