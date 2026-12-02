import { IsOptional, IsString } from 'class-validator';

/**
 * GET /api/project/product/list 的 query DTO
 *
 * 预留：T6 迁移 demo Product 时由 Controller 的 @Query() 挂载。
 * 对照 elpis-demo/app/router-schema/business.js：page / size 必填，
 * 其余筛选项都可选；1.0 的 query 值一律是字符串。
 */
export class GetProductListDto {
  @IsString()
  page: string;

  @IsString()
  size: string;

  @IsOptional()
  @IsString()
  product_name?: string;

  @IsOptional()
  @IsString()
  price?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  create_time_start?: string;

  @IsOptional()
  @IsString()
  create_time_end?: string;
}
