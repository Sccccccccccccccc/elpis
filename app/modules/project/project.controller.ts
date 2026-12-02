import { Controller, Get, Query } from '@nestjs/common';
import { BaseController } from '../../common/base/base.controller';
import { GetListDto } from './dto/get-list.dto';
import { GetProjectDto } from './dto/get-project.dto';
import type { ModelDefinition, ProjectDefinition } from './model.service';
import { ProjectService } from './project.service';

/**
 * 项目 Controller
 *
 * 对照 1.0 app/controller/project.js + app/router/project.js：
 *   GET /api/project
 *   GET /api/project/list
 *   GET /api/project/model_list
 * 查询参数走 DTO：proj_key 为主，project_key 为 1.0 / demo 兼容别名。
 */
@Controller('api/project')
export class ProjectController extends BaseController {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  /**
   * 根据 ProjectKey 获取项目配置
   */
  @Get()
  get(@Query() dto: GetProjectDto) {
    const projectConfig = this.projectService.get(
      (dto.proj_key ?? dto.project_key) as string,
    );

    if (!projectConfig) {
      return this.fail('获取项目异常', 50000);
    }

    return this.success(projectConfig);
  }

  /**
   * 获取当前 ProjectKey 模型下的项目列表（如果无 ProjectKey, 全量获取）
   */
  @Get('list')
  getList(@Query() dto: GetListDto) {
    const projectList = this.projectService.getList({
      projKey: dto.proj_key ?? dto.project_key,
    });

    const dtoProjectList = projectList.map((project) => {
      const { modelKey, key, name, desc, homePage } = project;
      return {
        modelKey,
        key,
        name,
        desc,
        homePage,
      };
    });

    return this.success(dtoProjectList);
  }

  /**
   * 获取所有模型与项目的结构化数据
   */
  @Get('model_list')
  async getModelList() {
    const modelList = await this.projectService.getModelList();

    const dtoModelList = modelList.map((item) => {
      const { model, project } = item;
      const { key, name, desc } = model as ModelDefinition;

      const dtoProject: Record<string, Record<string, unknown>> = {};
      for (const projKey in project) {
        const {
          key: projectKey,
          name: projectName,
          desc: projectDesc,
          homePage,
        } = (project as Record<string, ProjectDefinition>)[projKey];
        dtoProject[projKey] = {
          key: projectKey,
          name: projectName,
          desc: projectDesc,
          homePage,
        };
      }

      return {
        model: { key, name, desc },
        project: dtoProject,
      };
    });

    return this.success(dtoModelList);
  }
}
