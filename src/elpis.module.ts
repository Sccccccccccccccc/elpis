import { Module } from '@nestjs/common';
import { ExtendModule } from './extend/extend.module';
import { ProjectModule } from './modules/project/project.module';

/**
 * 框架 Module 聚合
 *
 * 1.0 里 elpis-core 用 extend loader 扫目录、把扩展挂到 app 上；
 * 2.0 改成显式的 Nest Module：这里 import 谁，谁才进入框架的依赖图。
 * 后续 View / 业务模块也在这里聚合。
 */
@Module({
  imports: [ExtendModule, ProjectModule],
})
export class ElpisModule {}
