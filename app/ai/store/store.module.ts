import { Module } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { TraceService } from '../trace/trace.service';
import { resolveTraceStorePath } from './internal/load-store-config';
import { FileTraceStore } from './reference/file-trace.store';
import { TRACE_STORE, type TraceStore } from './store.interface';

/**
 * Store 装配
 *
 * Trace 只有 FileTraceStore 一份实现；换驱动只改 TRACE_STORE 的 useFactory 绑定。
 * ConfigService 由全局 ConfigModule 提供（框架 config.default.js ← 业务 config）。
 */
@Module({
  providers: [
    TraceService,
    {
      provide: TRACE_STORE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): TraceStore =>
        new FileTraceStore(resolveTraceStorePath(configService)),
    },
  ],
  exports: [TraceService, TRACE_STORE],
})
export class StoreModule {}
