/**
 * 业务仓的 Nest 公共出口：@scccccccc/elpis/nest
 *
 * 业务仓（elpis-demo）不直接依赖 @nestjs，而是从这里取：
 * - Nest 装饰器 / 类型：@nestjs/common + @nestjs/core（含 APP_GUARD 等 token）
 * - 框架的 BaseController（success / fail）
 * - 框架内核 provider：ConfigService / DatabaseProvider / LoggerProvider
 * - RedirectException（Guard 里抛 302 给全局 Filter 处理）
 *
 * 入口放在 nest/ 目录而不是根目录 nest.js：
 * Windows 的 cmd 会把根目录 nest.js 当成 nest 命令执行，导致 npm run build
 * 变成空跑。目录形式 @scccccccc/elpis/nest 同样能被 Node/TS 解析。
 */
const common = require('@nestjs/common');
const core = require('@nestjs/core');

const { BaseController } = require('../dist/common/base/base.controller');
const { ConfigService } = require('../dist/config/config.service');
const { DatabaseProvider } = require('../dist/extend/database.provider');
const { LoggerProvider } = require('../dist/extend/logger.provider');
const { RedirectException } = require('../dist/common/exceptions/redirect.exception');

module.exports = {
  ...common,
  ...core,
  BaseController,
  ConfigService,
  DatabaseProvider,
  LoggerProvider,
  RedirectException,
};
