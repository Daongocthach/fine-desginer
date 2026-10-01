import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { MAX_WATCHED_TAGS } from '../tag-values.constants';

export const TAG_VALUE_MODES = ['live', 'simulator'] as const;
export const TAG_VALUE_CONSUMERS = ['designer', 'runtime'] as const;
export type TagValueMode = (typeof TAG_VALUE_MODES)[number];
export type TagValueConsumer = (typeof TAG_VALUE_CONSUMERS)[number];

export class ReadTagValuesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: MAX_WATCHED_TAGS,
    description:
      'Tags whose values are needed, e.g. the tags bound on the open screen and popup.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_WATCHED_TAGS)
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

/**
 * WebSocket `subscribe` message: replaces the subscription with the same `id`
 * on this connection. The server answers with a `snapshot`, then `delta`s.
 */
export class SubscribeTagValuesDto extends ReadTagValuesDto {
  /** Chosen by the client to tell its subscriptions apart. */
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  id: number;

  @IsUUID('all')
  projectId: string;
}
