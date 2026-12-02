import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import md5 from 'md5';
import { ConfigService } from '../../config/config.service';

/** 签名密钥：signature = md5(`${SIGN_KEY}_${st}`) */
const SIGN_KEY = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212';

/** 时间戳允许的最大偏差：600000ms */
const SIGN_TIMEOUT = 600000;

/** Guard 只用到请求路径和签名头，避免直接依赖 Koa/Express 的类型 */
interface ApiRequest {
  path: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * API 验签 Guard
 *
 * 对照 1.0 app/middleware/api-sign-verify.js：
 *   - 只校验 /api 路径，页面 / 静态资源直接放行
 *   - s_t 缺失、非法或与当前时间偏差超过 600000ms → 过期
 *   - signature = md5(`${signKey}_${st}`)，与 s_sign 大小写不敏感比较
 *   - 白名单从 ConfigService 的 apiSignVerify.whiteList 读取
 *
 * 失败时抛 HttpException：由全局 AllExceptionsFilter 原样写回，
 * 保持 1.0 的 HTTP 200 + { success: false, message, code: 445 }。
 */
@Injectable()
export class ApiSignGuard implements CanActivate {
  private readonly whiteList: string[];

  constructor(private readonly configService: ConfigService) {
    const whiteList = this.configService.get('apiSignVerify.whiteList');
    this.whiteList = Array.isArray(whiteList) ? (whiteList as string[]) : [];
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const { path, headers } = request;

    // 只对 /api 请求做签名校验；白名单路径直接放行
    if (!path.startsWith('/api') || this.whiteList.includes(path)) {
      return true;
    }

    const { s_sign: sSign, s_t: st } = headers;

    // 1.0：signature = md5(`${signKey}_${st}`)
    const signature = md5(`${SIGN_KEY}_${st}`).toLowerCase();

    const stNumber = Number(st);
    const expired =
      !st ||
      !Number.isFinite(stNumber) ||
      Math.abs(Date.now() - stNumber) > SIGN_TIMEOUT;

    if (!sSign || expired || signature !== String(sSign).toLowerCase()) {
      throw new HttpException(
        {
          success: false,
          message: 'signature not correct or api timeout!!',
          code: 445,
        },
        HttpStatus.OK,
      );
    }

    return true;
  }
}
