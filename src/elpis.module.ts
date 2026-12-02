import { Module, type INestApplication } from '@nestjs/common';
import { applyStaticAssets } from './common/middleware/static.middleware';
import { ExtendModule } from './extend/extend.module';
import { ProjectModule } from './modules/project/project.module';
import { ViewModule } from './modules/view/view.module';

/**
 * 框架 Module 聚合
 *
 * 1.0 里 elpis-core 用 extend loader 扫目录、把扩展挂到 app 上；
 * 2.0 改成显式的 Nest Module：这里 import 谁，谁才进入框架的依赖图。
 * 后续业务模块也在这里聚合。
 */
@Module({
  imports: [ExtendModule, ProjectModule, ViewModule],
})
export class ElpisModule {
  /**
   * 静态资源兜底
   *
   * 不用 MiddlewareConsumer.apply().forRoutes('*')：Nest 12 会把它挂成
   * app.all('/{*path}')，静态目录的 301 会被兜底路由接住再进 Filter，最后变成 50000。
   * main.ts 在 NestFactory.create 之后、listen 之前调用，让静态中间件先于路由。
   */
  static configureStatic(app: INestApplication): void {
    applyStaticAssets(app);
  }
}
