import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  TAG_VALUE_CONSUMERS,
  type TagValueConsumer,
} from './read-tag-values.dto';

export class WriteTagValueDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  tagId: string;

  @ApiProperty({
    oneOf: [{ type: 'number' }, { type: 'boolean' }, { type: 'string' }],
    description:
      'Scalar value; converted to the OPC UA data type of the node (Boolean, integer, Float/Double, String).',
  })
  @IsDefined()
  value: unknown;

  @ApiPropertyOptional({ enum: TAG_VALUE_CONSUMERS, default: 'runtime' })
  @IsOptional()
  @IsIn(TAG_VALUE_CONSUMERS)
  consumer?: TagValueConsumer;
}
