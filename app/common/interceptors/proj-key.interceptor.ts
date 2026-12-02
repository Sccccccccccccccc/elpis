import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';

// 框架自己的 ProjectController 接口：用 project_key query，不要求 header
const FRAMEWORK_PROJECT_PATHS = new Set([
  '/api/project',
  '/api/project/list',
  '/api/project/model_list',
]);

/**
 * 项目标识拦截器
 *
 * 对照 1.0 app/middleware/project-handler.js 的业务口径：
 * - 只处理项目下业务 API（当前是 /api/project/product*、product_enum/*）
 * - 框架自己的 /api/project、/api/project/list、/api/project/model_list 不走
 *   （这些接口用 project_key query，不需要 header）
 * - 从 request.headers.project_key 取值
 * - 缺了：HTTP 200 + { success:false, message:'缺少项目标识', code:446 }，不调 next.handle()
 * - 取到：挂到 request.projKey，再 next.handle()
 *
 * 迁移后 Controller 只读 req.projKey，不再自己读 header / 返回 446。
 */
@Injectable()
export class ProjKeyInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const path = String(request.path || '');

    if (
      path.indexOf('/api/project/') < 0 ||
      FRAMEWORK_PROJECT_PATHS.has(path)
    ) {
      return next.handle();
    }

    const projKey = request.headers ? request.headers['project_key'] : undefined;

    if (typeof projKey !== 'string' || !projKey) {
      throw new HttpException(
        {
          success: false,
          message: '缺少项目标识',
          code: 446,
        },
        HttpStatus.OK,
      );
    }

    request.projKey = projKey;

    return next.handle();
  }
}
