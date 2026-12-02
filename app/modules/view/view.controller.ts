import { Controller, Get, Param, Query } from '@nestjs/common';
import * as nunjucks from 'nunjucks';
import * as path from 'path';
import { ConfigService } from '../../config/config.service';
import { LoggerProvider } from '../../extend/logger.provider';

/** 模板根目录：对照 1.0 app/middleware.js 里 koaNunjucks 的 path */
const VIEW_ROOT = path.resolve(process.cwd(), 'app/public');

/**
 * Nunjucks 环境：noCache / trimBlocks 与 1.0 koa-nunjucks-2 的 nunjucksConfig 一致。
 * 1.0 的 ext: 'tpl' 由 koa-nunjucks-2 自动追加，这里在模板名里显式写 .tpl。
 */
const nunjucksEnv = nunjucks.configure(VIEW_ROOT, {
  noCache: true,
  trimBlocks: true,
});

/**
 * 模板变量，对照 1.0 app/controller/view.js 只保留这四个。
 * 注意 Part1 生成的 .tpl 里变量名是 project_key（1.0 同名），
 * projKey 是 Controller 里从 query.proj_key 取到的局部变量。
 */
interface ViewLocals {
  project_key: string | string[] | undefined;
  name: unknown;
  env: string;
  options: string;
}

/**
 * 视图 Controller
 *
 * 对照 1.0 app/controller/view.js + app/router/view.js：
 *   /view/:page            渲染 dist/entry.{page}.tpl
 *   /view/:page/:path(.*)  history 模式下的子路由，后面的片段交给前端，服务端不解析
 * 业务 API 不在这里迁移。
 */
@Controller('view')
export class ViewController {
  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerProvider,
  ) {}

  /**
   * 渲染页面
   *
   * Nest 12 用 path 数组把两条路由挂在同一个方法上：
   * - 不能写 @Get(':page/*')：匿名通配符挂不上
   * - 也不能叠两个 @Get：后一个会覆盖前一个，/view/dashboard/schema 会 50000
   */
  @Get([':page', ':page/{*path}'])
  async render(
    @Param('page') page: string,
    @Query() query: Record<string, string | string[] | undefined>,
  ): Promise<string> {
    // page 只取第一段，后面的 schema 给前端路由
    this.logger.info(`[ViewController] page: ${page}`);
    this.logger.info(`[ViewController] query: ${JSON.stringify(query)}`);

    const projKey = query.proj_key ?? query.project_key;

    const locals: ViewLocals = {
      // 1.0 view.js 与 Part1 的 .tpl 都用 project_key 这个名字；
      // proj_key 是 2.0 主参数，project_key 是 1.0 / demo 的兼容别名
      project_key: projKey,
      name: this.configService.get('name'),
      // 1.0 app.env.get()：优先 _ENV，兼容 NODE_ENV，兜底 local
      env: process.env._ENV ?? process.env.NODE_ENV ?? 'local',
      // 启动参数（1.0 的 app.options）由 ConfigService 保存，不碰 app.options
      options: JSON.stringify(this.configService.getBootstrapOptions()),
    };

    return this.renderTemplate(`dist/entry.${page}.tpl`, locals);
  }

  /** 对齐 koa-nunjucks-2 的 env.renderAsync：模板不存在时抛 template not found */
  private renderTemplate(template: string, locals: ViewLocals): Promise<string> {
    return new Promise((resolve, reject) => {
      nunjucksEnv.render(template, locals, (err: Error | null, result: string) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(result);
      });
    });
  }
}
