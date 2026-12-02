import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiSignGuard } from './common/guards/api-sign.guard';
import { ConfigModule } from './config/config.module';
import type { BootstrapOptions } from './config/bootstrap-options';
import { ElpisModule } from './elpis.module';

/**
 * 应用根模块
 *
 * register(options) 把 serverStart 的启动参数交给 ConfigModule，
 * 同时挂上框架 Module 聚合；NestFactory 创建应用时由 Nest 装配整棵树。
 *
 * APP_GUARD：全局验签，等价于 1.0 的 app.middleware.apiSignVerify。
 */
@Module({})
export class AppModule {
  static register(options: BootstrapOptions = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.register(options), ElpisModule.register()],
      providers: [
        {
          provide: APP_GUARD,
          useClass: ApiSignGuard,
        },
      ],
    };
  }
}
