import { IsString, Length, Matches } from 'class-validator';

/**
 * POST /api/auth/login 的 body DTO
 *
 * 预留：T6 迁移 demo Auth 时由 Controller 的 @Body() 挂载。
 * 对照 elpis-demo/app/router-schema/auth.js：
 *   email    5–254 位，简单邮箱格式
 *   password 8–128 位（不 trim，前后空格也算有效字符）
 */
export class LoginDto {
  @IsString()
  @Length(5, 254)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  email: string;

  @IsString()
  @Length(8, 128)
  password: string;
}
