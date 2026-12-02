import type { INestApplication } from '@nestjs/common';
import * as express from 'express';
import * as path from 'path';

/**
 * 静态资源中间件
 *
 * 对照 1.0 app/middleware.js 的 koa-static：框架与业务仓的 app/public
 * 都挂到站点根（不是只挂 /static 前缀），顺序保持 1.0 的「框架在前、业务在后」。
 *
 * - fallthrough: true：找不到文件就 next()，继续走后面的 Nest 路由，等价 koa-static
 * - redirect: false：关掉目录补尾斜杠的 301，避免 301 被 Nest 兜底路由接成 50000
 *
 * 必须在 NestFactory.create 之后、listen（init）之前调用：
 * 此时路由还没注册，静态中间件才能先于 /view 与 API 路由执行。
 */
export function applyStaticAssets(app: INestApplication): void {
  const httpApp = app.getHttpAdapter().getInstance();

  // 框架自带的静态资源：app/public/static、app/public/dist/prod 等
  httpApp.use(
    express.static(path.resolve(__dirname, '../../../app/public'), {
      fallthrough: true,
      redirect: false,
    }),
  );

  // 业务仓的静态资源：process.cwd()/app/public（vite 产物、业务 static）
  httpApp.use(
    express.static(path.resolve(process.cwd(), 'app/public'), {
      fallthrough: true,
      redirect: false,
    }),
  );
}
