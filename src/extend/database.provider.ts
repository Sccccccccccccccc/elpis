import { Injectable } from '@nestjs/common';
import knex from 'knex';
import { ConfigService } from '../config/config.service';

/**
 * 数据库扩展
 *
 * 连接配置由 ConfigService 统一合并，这里只把 config.db 交给 knex。
 * 1.0 的 db 仍是 pg 的 { connectionString, pool } 形状，没有 client 字段；
 * 在业务配置迁到 knex 之前先不创建实例，保证 serverStart 仍能监听 8080。
 */
@Injectable()
export class DatabaseProvider {
  readonly db: ReturnType<typeof knex> | undefined;

  constructor(private readonly configService: ConfigService) {
    const dbConfig = this.configService.get('db') as { client?: unknown } | undefined;
    if (!dbConfig || !dbConfig.client) {
      return;
    }
    this.db = knex(dbConfig as unknown as knex.Config);
  }
}
