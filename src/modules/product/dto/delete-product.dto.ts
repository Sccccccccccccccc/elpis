import { IsString } from 'class-validator';

/**
 * DELETE /api/project/product 的 body DTO
 *
 * 预留：T6 迁移 demo Product 时由 Controller 的 @Body() 挂载。
 * 对照 elpis-demo/app/router-schema/business.js：required 里是
 * ['product_id', 'product_key']，product_key 虽没写进 properties 但 1.0 照样要求，
 * 这里按 1.0 原样保留；T6 回归时若前端不传再回来对齐。
 */
export class DeleteProductDto {
  @IsString()
  product_id: string;

  @IsString()
  product_key: string;
}
