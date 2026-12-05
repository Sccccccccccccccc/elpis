import { Injectable } from '@nestjs/common';
import { SkillScannerService } from '../skill/skill-scanner.service';
import type { SkillContext } from '../skill/skill.interface';
import { ToolRegistryService } from '../tool/tool-registry.service';
import type { ToolContext } from '../tool/tool.interface';
import type { ExecuteResult } from './runtime.types';

/**
 * 执行器
 *
 * 按名字先找 Skill，再找 Tool；未知名字返回结构化错误（Orchestrator 记 observe 步），
 * 执行异常也只回错误，不把运行循环打断。
 */
@Injectable()
export class ExecutorService {
  constructor(
    private readonly skillScanner: SkillScannerService,
    private readonly toolRegistry: ToolRegistryService,
  ) {}

  async execute(
    name: string,
    args: Record<string, unknown>,
    ctx: SkillContext | ToolContext = {},
  ): Promise<ExecuteResult> {
    const skill = this.skillScanner.get(name);

    if (skill) {
      try {
        return {
          kind: 'skill',
          ok: true,
          value: await skill.execute(args, ctx as SkillContext),
        };
      } catch (error) {
        return { kind: 'skill', ok: false, error: this.reason(error) };
      }
    }

    const tool = this.toolRegistry.get(name);

    if (tool) {
      try {
        return {
          kind: 'tool',
          ok: true,
          value: await tool.execute(args, ctx as ToolContext),
        };
      } catch (error) {
        return { kind: 'tool', ok: false, error: this.reason(error) };
      }
    }

    return {
      kind: 'unknown',
      ok: false,
      error: `unknown skill or tool: ${name}`,
    };
  }

  private reason(error: unknown): string {
    return error instanceof Error && error.message
      ? error.message
      : String(error);
  }
}
