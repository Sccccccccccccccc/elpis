import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 302 重定向异常
 *
 * Guard / Interceptor 里拿不到「直接写响应」的机会，
 * 抛这个异常交给全局 AllExceptionsFilter 调 httpAdapter.redirect 完成 302。
 * 1.0 的 auth 中间件未登录跳登录页就是靠 redirect，这里保持同样行为。
 */
export class RedirectException extends HttpException {
  constructor(
    readonly location: string,
    status: number = HttpStatus.FOUND,
  ) {
    super({ success: false, message: 'redirect', code: status }, status);
  }
}
