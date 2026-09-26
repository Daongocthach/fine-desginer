import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export class ProjectLanguageDto {
  @IsString()
  @Matches(LOCALE_PATTERN)
  @MaxLength(35)
  locale: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  displayName: string;

  @IsBoolean()
  isDefault: boolean;
}

export class PutProjectLanguagesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProjectLanguageDto)
  languages: ProjectLanguageDto[];
}

export class GetTranslationsQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize = 50;
}

export class WidgetTranslationDto {
  @IsUUID()
  widgetId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  property: string;

  @IsString()
  @Matches(LOCALE_PATTERN)
  @MaxLength(35)
  locale: string;

  @IsString()
  @MaxLength(20000)
  value: string;
}

export class BulkUpsertTranslationsDto {
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => WidgetTranslationDto)
  translations: WidgetTranslationDto[];
}

export class AiTranslateDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(LOCALE_PATTERN, { each: true })
  targetLocales?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string;

  @IsOptional()
  @IsBoolean()
  overwriteManual?: boolean;
}
