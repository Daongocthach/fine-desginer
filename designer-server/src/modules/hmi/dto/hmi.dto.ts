import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { ComponentSource, ScreenDocument } from '../../../hmi-core';

export class SaveScreenDocumentDto {
  /** Revision the client edited; 0 when the screen had no saved document. */
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  baseRevision: number;

  /** Validated by hmi-core (structure, references, limits) in the service. */
  @IsObject()
  document: ScreenDocument;
}

export class CreateComponentDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9-]{1,62}(\.[a-z0-9-]{1,62})?$/)
  key: string;

  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsObject()
  source: ComponentSource;
}

export class SaveComponentDraftDto {
  @IsObject()
  source: ComponentSource;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  /** Draft version the client edited (optimistic concurrency). */
  @IsOptional()
  @IsInt()
  @Min(1)
  baseVersion?: number;
}

export class PublishComponentDto {
  @IsInt()
  @Min(1)
  version: number;
}

export class ValidateComponentDto {
  @IsObject()
  source: ComponentSource;
}

export class ArchiveComponentDto {
  @IsBoolean()
  archived: boolean;
}

export class ComponentRefDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  id: string;

  @IsInt()
  @Min(1)
  version: number;
}

export class ResolveComponentsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ComponentRefDto)
  refs: ComponentRefDto[];
}

export class ListComponentsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;
}

export class PageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

export class AssetQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(['IMAGE', 'MODEL3D'])
  kind?: 'IMAGE' | 'MODEL3D';
}

export class UploadModelDto {
  /** Triangulation detail of STEP/IGES/BREP files (default medium); ignored for mesh formats. */
  @IsOptional()
  @IsIn(['low', 'medium', 'high'])
  quality?: 'low' | 'medium' | 'high';
}

const PART_KEY_RE = /^\d+(\/\d+)*$/;

export class DetectModelJointsDto {
  /** `/uploads/...` URL or asset id of the model. */
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  model!: string;

  /** One part (its children are jointed) or the parts to joint. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @Matches(PART_KEY_RE, { each: true })
  parts!: string[];

  /** Part the others hang from; by default the largest end of the chain. */
  @IsOptional()
  @IsString()
  @Matches(PART_KEY_RE)
  base?: string;
}

export class StartModelUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName!: string;

  /** Total size in bytes; the file is then sent in chunks of the returned chunkSize. */
  @IsInt()
  @Min(1)
  size!: number;
}

export class PublishProjectDto {
  @IsOptional()
  @IsBoolean()
  publishDraftComponents?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
