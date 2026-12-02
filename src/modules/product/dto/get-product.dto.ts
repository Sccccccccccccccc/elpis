import { IsString } from 'class-validator';

/**
 * GET /api/project/product 的 query DTO
 *
 * 预留：T6 迁移 demo Product 时由 Controller 的 @Query() 挂载。
 * 对照 elpis-demo/app/router-schema/business.js：product_id 必填字符串。
 */
export class GetProductDto {
  @IsString()
  product_id: string;
}
