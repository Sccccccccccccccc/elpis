import { Module } from '@nestjs/common';
import { ModelService } from './model.service';
import { ProjectController } from './project.controller';
import { ProjectService } from './project.service';

/**
 * 项目模块
 *
 * controllers 接管 /api/project 三接口；ProjectService 依赖 ModelService，
 * 两者都在本模块内注册。BaseController 是类继承基类，不是 Provider。
 * 导出 ProjectService，供后续 Skill / Agent 模块注入。
 */
@Module({
  controllers: [ProjectController],
  providers: [ProjectService, ModelService],
  exports: [ProjectService],
})
export class ProjectModule {}
