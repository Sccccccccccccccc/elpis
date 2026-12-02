import { IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';

/**
 * GET /api/project 的 query DTO
 *
 * proj_key 是主参数，必填字符串。
 * 1.0 controller 和 demo dashboard 实际发送 project_key，保留兼容别名：
 * 只有 project_key 时用它兜底，两个都没有仍然校验失败。
 */
export class GetProjectDto {
  @ValidateIf(
    (dto: GetProjectDto) => dto.proj_key !== undefined || dto.project_key === undefined,
  )
  @IsString()
  @IsNotEmpty()
  proj_key: string;

  @IsOptional()
  @IsString()
  project_key?: string;
}
