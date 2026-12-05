import { mkdir, readFile, writeFile } from 'fs/promises';
import * as path from 'path';
import type { TraceRecord } from '../../trace/trace.interface';
import type { TraceStore } from '../store.interface';

/**
 * Trace 的唯一实现（文件版）
 *
 * 每个 runId 一个 JSON 文件：<rootDir>/<runId>.json。
 * 不挂 @Injectable：由 StoreModule 的工厂 new FileTraceStore(path) 注入 TRACE_STORE，
 * 换驱动只改 token 绑定，不加第二份实现。
 */
export class FileTraceStore implements TraceStore {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  async save(run: TraceRecord): Promise<void> {
    const file = this.resolveFile(run.runId);

    await mkdir(this.rootDir, { recursive: true });
    await writeFile(file, JSON.stringify(run, null, 2), 'utf8');
  }

  async load(runId: string): Promise<TraceRecord | undefined> {
    try {
      const content = await readFile(this.resolveFile(runId), 'utf8');

      return JSON.parse(content) as TraceRecord;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return undefined;
      }

      throw error;
    }
  }

  /** runId 只允许字母数字与 _-，避免拼出目录穿越路径 */
  private resolveFile(runId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(runId)) {
      throw new Error(`invalid trace runId: ${runId}`);
    }

    return path.join(this.rootDir, `${runId}.json`);
  }
}
