import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { RedirectException } from '../exceptions/redirect.exception';
import { ConfigService } from '../../config/config.service';

/**
 * 路由兜底
 *
 * 对照 1.0 elpis-core/loader/router.js 的 router.get('*')：
 * - 配置了 homePage 且当前 path 不是 homePage → 302 到 homePage
 * - 否则 404 'Not Found'（@HttpCode 明确覆盖 Nest POST 之外的默认值）
 *
 * 必须挂在所有业务 Module 之后（ElpisModule imports 最后一项）：
 * 如果排在业务 Module 前面，GET /api/project/product/list 会被它抢走。
 */
@Controller()
export class FallbackController {
  constructor(private readonly configService: ConfigService) {}

  @Get('*')
  @HttpCode(HttpStatus.NOT_FOUND)
  @Header('Content-Type', 'text/plain')
  fallback(@Req() req: any) {
    const homePage = this.configService.get('homePage') as string | undefined;

    if (homePage && homePage !== req.path) {
      throw new RedirectException(homePage);
    }

    return 'Not Found';
  }
}
