import { Injectable } from '@nestjs/common';
import { ModelService, type ModelItem, type ProjectDefinition } from './model.service';

/**
 * 项目服务
 *
 * 对照 1.0 app/service/project.js：数据来自 model/index.js 扫描出的
 * 业务 model/ 配置，返回值结构与 1.0 保持一致。
 */
@Injectable()
export class ProjectService {
  constructor(private readonly modelService: ModelService) {}

  /**
   * 根据 project_key 获取项目配置
   */
  get(projKey: string): ProjectDefinition | undefined {
    let projectConfig: ProjectDefinition | undefined;

    this.modelService.getModelList().forEach((modelItem) => {
      const project = modelItem.project as Record<string, ProjectDefinition>;
      if (project[projKey]) {
        projectConfig = project[projKey];
      }
    });

    return projectConfig;
  }

  /**
   * 获取当前 ProjectKey 模型下的项目列表（如果无 ProjectKey, 全量获取）
   */
  getList({ projKey }: { projKey?: string }): ProjectDefinition[] {
    const projectList: ProjectDefinition[] = [];

    this.modelService.getModelList().forEach((modelItem) => {
      const { project } = modelItem;
      const projectMap = project as Record<string, ProjectDefinition>;

      // 如果有传 project_key，则只获取该 ProjectKey 下的项目，不传的情况下获取全量
      if (projKey && !projectMap[projKey]) {
        return;
      }

      for (const key in projectMap) {
        projectList.push(projectMap[key]);
      }
    });

    return projectList;
  }

  /**
   * 获取所有模型与项目的结构化数据
   */
  async getModelList(): Promise<ModelItem[]> {
    // 没有连接到数据库，暂时返回 mock 数据
    return this.modelService.getModelList();
  }
}
