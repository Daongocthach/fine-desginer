import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class HttpApiPreviewDto {
  @IsString()
  url: string;
  @IsOptional()
  @IsIn(['GET', 'POST'])
  method?: string;
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;
  @IsOptional()
  @IsString()
  body?: string | null;
  @IsOptional()
  @IsString()
  rowsPath?: string;
}
