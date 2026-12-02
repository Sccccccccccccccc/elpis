import 'reflect-metadata';
import { HttpException, HttpStatus, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { ValidationError } from 'class-validator';
import { AppModule } from './app.module';
import type { BootstrapOptions } from './config/bootstrap-options';

/**
 * 1.0 的 442：HTTP 200 + { success:false, code:442, message }。
 * Nest ValidationPipe 默认抛 400，这里用 exceptionFactory 拉回 200。
 */
function validationExceptionFactory(errors: ValidationError[]): HttpException {
  const details = errors
    .map((error) => {
      const constraints = Object.values(error.constraints ?? {});
      return constraints.length
        ? `${error.property}: ${constraints.join(', ')}`
        : error.property;
    })
    .join('; ');

  return new HttpException(
    {
      success: false,
      code: 442,
      message: `request validate fail: ${details}`,
    },
    HttpStatus.OK,
  );
}

/**
 * 启动入口
 *
 * 由 index.js 的 serverStart 调用。AppModule.register(options) 把启动参数
 * 交给 ConfigModule 合并配置，NestFactory 负责装配整棵模块树。
 */
export async function bootstrap(options: BootstrapOptions = {}) {
  const app = await NestFactory.create(AppModule.register(options));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  // 默认监听 8080，可用 PORT / HOST 覆盖
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);

  console.log(`elpis is running at http://${host}:${port}`);
  return app;
}
