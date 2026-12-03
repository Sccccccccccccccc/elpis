import {
  Module,
  type DynamicModule,
  type INestApplication,
} from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';
import { AiModule } from './ai/ai.module';
import { applyStaticAssets } from './common/middleware/static.middleware';
import { ExtendModule } from './extend/extend.module';
import { FallbackModule } from './common/fallback/fallback.module';
import { ProjectModule } from './modules/project/project.module';
import { ViewModule } from './modules/view/view.module';

const runtimeRequire = createRequire(__filename);

/** 框架自己的 dist/modules；框架自启动时不能把自己的内置 Module 当业务模块扫 */
const FRAMEWORK_DIST_MODULES = path.resolve(__dirname, 'modules');

/** 递归收集 dist/modules 下的 *.module.js（保留嵌套目录） */
function collectModuleFiles(dir: string): string[] {
  const files: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectModuleFiles(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.module.js')) {
      files.push(fullPath);
    }
  }

  return files;
}

/** 只认带 @Module() 元数据的导出，避免把文件里的 helper 当成 Module */
function isNestModule(value: unknown): value is new (...args: any[]) => any {
  if (typeof value !== 'function') {
    return false;
  }

  // Nest 12 的 @Module() 把 imports / providers / controllers / exports 分别挂到类上
  const moduleKeys = new Set<string>([
    MODULE_METADATA.IMPORTS,
    MODULE_METADATA.PROVIDERS,
    MODULE_METADATA.CONTROLLERS,
    MODULE_METADATA.EXPORTS,
  ]);

  return Reflect.getMetadataKeys(value).some((key) => moduleKeys.has(String(key)));
}

/**
 * 扫描业务仓 dist/modules 下所有 *.module.js（支持嵌套目录）
 *
 * 业务仓源码仍写在 app/modules 下的 *.module.ts，改完先 build:modules。
 * 框架源码里不写任何业务类名，扫描不到时返回空数组，框架自身也能启动。
 */
function loadBusinessModules(): any[] {
  // server.js 只认编译产物：扫 process.cwd()/dist/modules，不扫源码，也不扫框架 app/modules
  const businessDistModules = path.resolve(process.cwd(), 'dist', 'modules');

  // 框架自己启动时（cwd 就是框架根目录），不要把自己 dist/modules 内置模块再扫一遍
  if (businessDistModules === FRAMEWORK_DIST_MODULES) {
    return [];
  }

  if (!fs.existsSync(businessDistModules)) {
    console.warn(
      `[elpis] 未找到 ${businessDistModules}，跳过业务模块扫描（先在业务仓执行 npm run build:modules）`,
    );
    return [];
  }

  const modules = new Set<any>();

  for (const file of collectModuleFiles(businessDistModules).sort()) {
    const exported = runtimeRequire(file);
    let found = false;

    for (const value of Object.values(exported)) {
      if (!isNestModule(value)) {
        continue;
      }

      modules.add(value);
      found = true;
    }

    if (!found) {
      console.warn(`[elpis] ${file} 没有导出 Nest Module，跳过`);
    }
  }

  return [...modules];
}

/**
 * 框架 Module 聚合
 *
 * 1.0 里 elpis-core 用 loader 扫目录、把扩展挂到 app 上；
 * 2.0 改成动态 Module：Extend / Project / View / ...扫到的业务模块 / FallbackModule。
 *
 * 顺序钉死，FallbackModule 必须最后：@Get('*') 若排在业务模块前面，
 * 会抢走业务 GET 路由（例如 GET /api/project/product/list 被 302 到 homePage）。
 */
@Module({})
export class ElpisModule {
  static register(): DynamicModule {
    return {
      module: ElpisModule,
      imports: [
        ExtendModule,
        ProjectModule,
        ViewModule,
        AiModule,
        ...loadBusinessModules(),
        FallbackModule,
      ],
    };
  }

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
