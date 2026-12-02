import { Injectable } from '@nestjs/common';
import { createRequire } from 'module';
import * as path from 'path';

/**
 * 模型配置
 *
 * 对照 1.0 model/index.js 的返回结构：
 *   [{ model: {...}, project: { [projKey]: {...} } }]
 * 这是业务 model/ 目录的配置数据，不是数据库实体。
 */
export interface ModelDefinition {
  key?: string;
  name?: string;
  desc?: string;
  [key: string]: unknown;
}

export interface ProjectDefinition {
  key?: string;
  modelKey?: string;
  name?: string;
  desc?: string;
  homePage?: string;
  [key: string]: unknown;
}

export interface ModelItem {
  model?: ModelDefinition;
  project?: Record<string, ProjectDefinition>;
}

type ModelLoader = (app: unknown) => ModelItem[];

const runtimeRequire = createRequire(__filename);

// 框架根目录的 model/index.js：loader 本身不改，内部按 process.cwd()/model 扫描业务模型
const modelLoaderPath = path.resolve(__dirname, '..', '..', '..', 'model', 'index.js');
const loadModel = runtimeRequire(modelLoaderPath) as ModelLoader;

@Injectable()
export class ModelService {
  private readonly modelList: ModelItem[];

  constructor() {
    this.modelList = loadModel({});
  }

  getModelList(): ModelItem[] {
    return this.modelList;
  }
}
