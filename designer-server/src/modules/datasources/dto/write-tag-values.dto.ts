import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import {
  TAG_VALUE_CONSUMERS,
  type TagValueConsumer,
} from './read-tag-values.dto';
import { WriteTagValueDto } from './write-tag-value.dto';

/** Tags one multi-write may carry. */
export const WRITE_MANY_MAX_TAGS = 100;

/** One tag of a multi-write; consumer and release are given once. */
export class WriteManyItemDto extends WriteTagValueDto {}

export class WriteTagValuesDto {
  @ApiProperty({ type: [WriteManyItemDto], maxItems: WRITE_MANY_MAX_TAGS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(WRITE_MANY_MAX_TAGS)
  @ValidateNested({ each: true })
  @Type(() => WriteManyItemDto)
  writes: WriteManyItemDto[];

  @ApiPropertyOptional({ enum: TAG_VALUE_CONSUMERS, default: 'runtime' })
  @IsOptional()
  @IsIn(TAG_VALUE_CONSUMERS)
  consumer?: TagValueConsumer;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Runtime only: release the client runs (409 RELEASE_OUTDATED once another is active).',
  })
  @IsOptional()
  @IsUUID('all')
  releaseId?: string;
}
