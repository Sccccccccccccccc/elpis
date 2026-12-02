import { IsOptional, IsString } from 'class-validator';

/**
 * GET /api/project/list 的 query DTO
 *
 * proj_key 可选字符串；project_key 为 1.0 / demo 兼容别名。
 */
export class GetListDto {
  @IsOptional()
  @IsString()
  proj_key?: string;

  @IsOptional()
  @IsString()
  project_key?: string;
}
