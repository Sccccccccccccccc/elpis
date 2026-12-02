import { Module } from '@nestjs/common';
import { FallbackController } from './fallback.controller';

/**
 * 路由兜底 Module
 *
 * ConfigService 是全局的；这里只挂兜底 Controller。
 * 在 ElpisModule.imports 中必须排在业务 Module 之后。
 */
@Module({
  controllers: [FallbackController],
})
export class FallbackModule {}
