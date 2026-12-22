import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const TAG_USAGE_FILTERS = ['used', 'unused'] as const;

export const TAG_PAGE_DEFAULT_LIMIT = 100;
export const TAG_PAGE_MAX_LIMIT = 500;

const trimToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

/** Search shared by the tag summary and the tag pages. */
export class ProjectTagSearchQueryDto {
  @ApiPropertyOptional({
    maxLength: 200,
    description:
      'Case-insensitive match on tag name, data type or connection name.',
  })
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({
    enum: TAG_USAGE_FILTERS,
    description:
      'Only tags used (or not used) by a screen, widget or event handler.',
  })
  @IsOptional()
  @IsIn(TAG_USAGE_FILTERS)
  usage?: (typeof TAG_USAGE_FILTERS)[number];
}

export class ProjectTagPageQueryDto extends ProjectTagSearchQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only tags of this connection.',
  })
  @IsOptional()
  @IsUUID()
  datasourceId?: string;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: TAG_PAGE_MAX_LIMIT,
    default: TAG_PAGE_DEFAULT_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TAG_PAGE_MAX_LIMIT)
  limit = TAG_PAGE_DEFAULT_LIMIT;
}
