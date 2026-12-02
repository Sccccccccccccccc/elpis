import 'express';

/**
 * 业务侧 Express Request 增强
 *
 * ProjKeyInterceptor 在通过 project_key 校验后把项目标识挂到 request.projKey。
 * 这里只做类型增强，不覆盖 express 自身的类型。
 */
declare module 'express-serve-static-core' {
  interface Request {
    projKey?: string;
  }
}
