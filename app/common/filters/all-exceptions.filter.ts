import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ConfigService } from '../../config/config.service';
import { LoggerProvider } from '../../extend/logger.provider';
import { RedirectException } from '../exceptions/redirect.exception';

/**
 * 全局异常过滤器
 *
 * 对照 1.0 app/middleware/error-handler.js：兜底所有「没有被 Controller 接住」的抛出异常。
 * Controller 里的 this.success / this.fail 是正常 return，Filter 根本看不到，
 * 所以这里不会、也不应该把业务正常返回再包一层。
 *
 * 三种出口：
 *   1. HttpException：本身就是主动抛出的 HTTP 异常（如 ValidationPipe 的 442），
 *      响应体已经按 1.0 约定组装好，原样返回，不能再套 50000
 *   2. template not found：302 重定向到 homePage（serverStart options 已由 ConfigService 合并）
 *   3. 其它未处理异常：HTTP 200 + { success: false, code: 50000, message: '服务器内部错误' }
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerProvider,
    private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse();
    const { httpAdapter } = this.httpAdapterHost;

    // Guard 抛出的 302 重定向：写 Location 并结束响应（1.0 auth 中间件的页面跳转）
    if (exception instanceof RedirectException) {
      httpAdapter.redirect(response, exception.getStatus(), exception.location);
      return;
    }

    // 主动抛出的 HttpException 自带响应内容，这里只负责把它写回，不再包装
    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      const status = exception.getStatus();

      httpAdapter.reply(
        response,
        typeof exceptionResponse === 'string'
          ? { statusCode: status, message: exceptionResponse }
          : exceptionResponse,
        status,
      );
      return;
    }

    // 1.0：先把异常打进日志，再决定怎么返回
    const { status, message, detail } = (exception ?? {}) as {
      status?: number;
      message?: string;
      detail?: unknown;
    };

    this.logger.info(JSON.stringify(exception));
    this.logger.error('[--- exception ---]:', exception);
    this.logger.error('[--- exception ---]:', status, message, detail);

    // 1.0：模板找不到时进行重定向（302 临时重定向），homePage 从 ConfigService 取
    if (message && message.indexOf('template not found') > -1) {
      httpAdapter.redirect(
        response,
        HttpStatus.FOUND,
        String(this.configService.get('homePage')),
      );

      // 重定向后必须 return：否则下面的 50000 body 会把 302 覆盖成一个 200 响应
      return;
    }

    const resBody = {
      success: false,
      code: 50000,
      message: '服务器内部错误',
    };

    httpAdapter.reply(response, resBody, HttpStatus.OK);
  }
}
