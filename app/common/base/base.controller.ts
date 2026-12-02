/**
 * Controller 基类
 *
 * 对照 1.0 app/controller/base.js：统一 success / fail 的返回结构。
 * Nest 里不接收 Koa 上下文，直接 return 对象，由框架设置 HTTP 200 并序列化。
 */
export class BaseController {
  /**
   * API 处理成功时返回的统一结构
   */
  protected success<T>(data: T = {} as T, metadata: Record<string, unknown> = {}) {
    return {
      success: true as const,
      data,
      metadata,
    };
  }

  /**
   * API 失败处理
   */
  protected fail(message: string, code: number) {
    return {
      success: false as const,
      message,
      code,
    };
  }
}
