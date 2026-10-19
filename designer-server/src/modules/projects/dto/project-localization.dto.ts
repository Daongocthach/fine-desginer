import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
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
import {
  GLOSSARY_KEY_PATTERN,
  GLOSSARY_MAX_TERMS,
  GLOSSARY_TEXT_MAX_LENGTH,
} from '../../../common/localization/widget-localization';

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

export class GlossaryTermDto {
  @IsString()
  @Matches(GLOSSARY_KEY_PATTERN)
  key: string;

  /** Text per project language locale; values are checked by the service. */
  @IsObject()
  texts: Record<string, string>;
}

export class PutGlossaryDto {
  @IsArray()
  @ArrayMaxSize(GLOSSARY_MAX_TERMS)
  @ValidateNested({ each: true })
  @Type(() => GlossaryTermDto)
  terms: GlossaryTermDto[];
}

export class GlossaryTranslateItemDto {
  @IsString()
  @Matches(GLOSSARY_KEY_PATTERN)
  key: string;

  /** Text in the default language (or the key when it has none). */
  @IsString()
  @MinLength(1)
  @MaxLength(GLOSSARY_TEXT_MAX_LENGTH)
  source: string;
}

export class TranslateGlossaryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GlossaryTranslateItemDto)
  items: GlossaryTranslateItemDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(LOCALE_PATTERN, { each: true })
  targetLocales: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string;
}
