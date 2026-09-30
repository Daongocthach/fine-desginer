import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
} from 'class-validator';

export const TAG_VALUE_MODES = ['live', 'simulator'] as const;
export const TAG_VALUE_CONSUMERS = ['designer', 'runtime'] as const;
export type TagValueMode = (typeof TAG_VALUE_MODES)[number];
export type TagValueConsumer = (typeof TAG_VALUE_CONSUMERS)[number];

export class ReadTagValuesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: 10_000,
    description:
      'Tags whose values are needed, e.g. the tags bound on the open screen and popup.',
  })
  @IsArray()
  @ArrayMaxSize(10_000)
  @IsUUID('all', { each: true })
  tagIds: string[];

  @ApiPropertyOptional({
    enum: TAG_VALUE_MODES,
    default: 'live',
    description:
      'live reads OPC_UA datasources; simulator reads SIMULATOR datasources.',
  })
  @IsOptional()
  @IsIn(TAG_VALUE_MODES)
  mode?: TagValueMode;

  @ApiPropertyOptional({ enum: TAG_VALUE_CONSUMERS, default: 'designer' })
  @IsOptional()
  @IsIn(TAG_VALUE_CONSUMERS)
  consumer?: TagValueConsumer;
}
