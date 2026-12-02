import { Module } from '@nestjs/common';
import { ExtendModule } from '../../extend/extend.module';
import { ViewController } from './view.controller';

/**
 * 视图模块
 *
 * 对照 1.0 的 app/controller/view.js + app/router/view.js：
 * /view/:page 渲染 Part1 vite 生成的 .tpl。
 * ConfigService 来自全局 ConfigModule；LoggerProvider 由 ExtendModule 提供。
 */
@Module({
  imports: [ExtendModule],
  controllers: [ViewController],
})
export class ViewModule {}
