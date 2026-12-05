import * as path from 'path';
import type { ConfigService } from '../../../config/config.service';

/** 未配置 ai.store.trace 时的 fallback 目录（相对业务仓 cwd） */
export const DEFAULT_TRACE_STORE_ROOT = '.elpis/trace';

/**
 * 读 ai.store.trace 字符串路径，解析成绝对路径
 *
 * 例：ai.store.trace = './data/trace' → <cwd>/data/trace；
 * 未配置或不是非空字符串时 fallback .elpis/trace。
 */
export function resolveTraceStorePath(configService: ConfigService): string {
  const configured = configService.get('ai.store.trace');
  const root =
    typeof configured === 'string' && configured.trim()
      ? configured.trim()
      : DEFAULT_TRACE_STORE_ROOT;

  return path.resolve(process.cwd(), root);
}
