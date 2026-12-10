import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export const FETCH_HTTP_METHODS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
] as const;
export type FetchHttpMethod = (typeof FETCH_HTTP_METHODS)[number];

/** Ad-hoc HTTP request proxied from a script (`ctx.fetch` / `fine.fetch`). */
export class FetchHttpApiDto {
  @ApiProperty({ example: 'https://api.example.com/items' })
  @IsString()
  url: string;

  @ApiPropertyOptional({ enum: FETCH_HTTP_METHODS, default: 'GET' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(FETCH_HTTP_METHODS)
  method?: FetchHttpMethod;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  body?: string | null;
}
