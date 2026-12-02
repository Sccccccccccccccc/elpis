import { Injectable } from '@nestjs/common';
import knex from 'knex';
import { ConfigService } from '../config/config.service';

/**
 * 把 1.0 的 pg Pool 选项收敛成 tarn 认的选项
 *
 * demo config 里是 pg 的 { max, connectionTimeoutMillis, idleTimeoutMillis }；
 * tarn 不认识 connectionTimeoutMillis，不转换会直接抛
 * "Tarn: unsupported option opt.connectionTimeoutMillis"。
 */
function toKnexPoolOptions(raw: unknown): knex.PoolConfig | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const source = raw as Record<string, unknown>;
  const pool: Record<string, number | boolean> = {};
  const tarnKeys = [
    'min',
    'max',
    'idleTimeoutMillis',
    'acquireTimeoutMillis',
    'createTimeoutMillis',
    'destroyTimeoutMillis',
    'reapIntervalMillis',
    'createRetryIntervalMillis',
    'propagateCreateError',
  ];

  for (const key of tarnKeys) {
    if (source[key] !== undefined) {
      pool[key] = source[key] as number | boolean;
    }
  }

  // 1.0 的 pg connectionTimeoutMillis ≈ tarn 的 acquireTimeoutMillis
  if (
    source.connectionTimeoutMillis !== undefined &&
    pool.acquireTimeoutMillis === undefined
  ) {
    pool.acquireTimeoutMillis = source.connectionTimeoutMillis as number;
  }

  return Object.keys(pool).length ? (pool as knex.PoolConfig) : undefined;
}

/**
 * 数据库扩展
 *
 * 连接配置由 ConfigService 统一合并：
 * - 1.0 形状 { connectionString, pool }：补默认 client = pg（demo 用这个）
 * - knex 形状 { client, connection, ... }：原样交给 knex
 * 业务侧统一通过 query() 使用，返回行数组；连接是懒建的，启动不连库。
 */
@Injectable()
export class DatabaseProvider {
  readonly db: ReturnType<typeof knex> | undefined;

  constructor(private readonly configService: ConfigService) {
    const dbConfig = this.configService.get('db') as
      | Record<string, unknown>
      | undefined;

    if (!dbConfig) {
      return;
    }

    if (dbConfig.client) {
      this.db = knex(dbConfig as unknown as knex.Config);
      return;
    }

    const connectionString = dbConfig.connectionString;
    if (typeof connectionString !== 'string' || !connectionString) {
      return;
    }

    this.db = knex({
      client: 'pg',
      connection: connectionString,
      pool: toKnexPoolOptions(dbConfig.pool),
    });
  }

  /**
   * 参数化查询（SQL 里用 ? 占位）
   *
   * 1.0 的 app.database.query 语义：返回行数组，SQL 错误向上抛，
   * 由全局 Filter 统一转 50000，不把 SQL / 连接信息返回前端。
   */
  async query<T = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<T[]> {
    if (!this.db) {
      throw new Error('[database] 未配置数据库连接');
    }

    // knex 的绑定值类型比自己写的联合类型宽，这里只做一次收窄
    const result = await this.db.raw(sql, params as unknown as any[]);

    if (Array.isArray(result)) {
      return result as T[];
    }

    return ((result as { rows?: T[] }).rows ?? []) as T[];
  }
}
