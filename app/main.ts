import 'reflect-metadata';
import { HttpException, HttpStatus, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { ValidationError } from 'class-validator';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ProjKeyInterceptor } from './common/interceptors/proj-key.interceptor';
import type { BootstrapOptions } from './config/bootstrap-options';
import { ConfigService } from './config/config.service';
import { ElpisModule } from './elpis.module';
import { LoggerProvider } from './extend/logger.provider';

/** 把 class-validator 的错误压成一行，只用于日志，不进响应体 */
function formatValidationDetails(errors: ValidationError[]): string {
  return errors
    .map((error) => {
      const constraints = Object.values(error.constraints ?? {});
      return constraints.length
        ? `${error.property}: ${constraints.join(', ')}`
        : error.property;
    })
    .join('; ');
}

/**
 * 1.0 的 442：HTTP 200 + { success: false, message: '参数校验失败', code: 442 }
 *
 * 对照 app/middleware/api-params-verify.js：校验失败时先打日志，
 * 响应体只给统一提示，不把具体失败字段暴露给前端。
 * Nest ValidationPipe 默认抛 400，这里用 exceptionFactory 拉回 200 + 1.0 响应体。
 */
function validationExceptionFactory(
  errors: ValidationError[],
  logger: LoggerProvider,
): HttpException {
  logger.error('[ValidationPipe] 参数校验失败:', formatValidationDetails(errors));

  return new HttpException(
    {
      success: false,
      message: '参数校验失败',
      code: 442,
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

  // 静态资源兜底：NestFactory.create 之后立刻挂到 Express，
  // 此时 listen/init 还没注册路由，静态中间件才会先于 /view 与 API 路由
  ElpisModule.configureStatic(app);

  const configService = app.get(ConfigService);
  const logger = app.get(LoggerProvider);

  // 全局异常兜底：只接住没被 Controller 处理的抛出异常，按 1.0 的 50000 格式返回
  app.useGlobalFilters(
    new AllExceptionsFilter(configService, logger, app.get(HttpAdapterHost)),
  );

  // 全局项目标识拦截器：/api/project/ 下的业务请求缺 project_key 时返回 446
  app.useGlobalInterceptors(new ProjKeyInterceptor());

  app.useGlobalPipes(
    new ValidationPipe({
      // 1.0 的 Ajv 只校验 schema 声明过的字段：额外字段忽略，不因多传而 442
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      exceptionFactory: (errors) => validationExceptionFactory(errors, logger),
    }),
  );

  // 默认监听 8080，可用 PORT / HOST 覆盖
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);

  console.log(`elpis is running at http://${host}:${port}`);
  return app;
}
