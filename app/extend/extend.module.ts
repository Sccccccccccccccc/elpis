import { Global, Module } from '@nestjs/common';
import { DatabaseProvider } from './database.provider';
import { LoggerProvider } from './logger.provider';

/**
 * 框架扩展 Module
 *
 * 全局化：业务仓的 Nest Module（由 elpis 内核加载）可以直接注入
 * DatabaseProvider / LoggerProvider，不需要 import 框架内部 Module。
 */
@Global()
@Module({
  providers: [DatabaseProvider, LoggerProvider],
  exports: [DatabaseProvider, LoggerProvider],
})
export class ExtendModule {}
