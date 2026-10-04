import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** A tag list table shows at most this many rows per page. */
export const RUNTIME_TAG_PAGE_MAX_LIMIT = 100;

export class RuntimeTagListQueryDto {
  @ApiProperty({
    format: 'uuid',
    description: 'TAG_TABLE widget (tag list mode) of the active release.',
  })
  @IsUUID()
  widgetId!: string;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: RUNTIME_TAG_PAGE_MAX_LIMIT,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RUNTIME_TAG_PAGE_MAX_LIMIT)
  limit = 20;
}
