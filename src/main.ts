import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import type { BootstrapOptions } from './config/bootstrap-options';

/**
 * 启动入口
 *
 * 由 index.js 的 serverStart 调用。AppModule.register(options) 把启动参数
 * 交给 ConfigModule 合并配置，NestFactory 负责装配整棵模块树。
 */
export async function bootstrap(options: BootstrapOptions = {}) {
  const app = await NestFactory.create(AppModule.register(options));

  // 默认监听 8080，可用 PORT / HOST 覆盖
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);

  console.log(`elpis is running at http://${host}:${port}`);
  return app;
}
