import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDefined,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateIf,
} from 'class-validator';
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
      'Scalar value; converted to the OPC UA data type of the node (Boolean, integer, Float/Double, String). Modbus TCP: true/false for a coil; for a holding register the engineering value is unscaled ((value - valueOffset) / scale) and encoded with the tag data type and byte order. Internal variables also accept null and, for JSON variables, any JSON value.',
  })
  // null is allowed (resets an internal variable); the service checks the type.
  @ValidateIf((dto: WriteTagValueDto) => dto.value !== null)
  @IsDefined()
  value: unknown;

  @ApiPropertyOptional({ enum: TAG_VALUE_CONSUMERS, default: 'runtime' })
  @IsOptional()
  @IsIn(TAG_VALUE_CONSUMERS)
  consumer?: TagValueConsumer;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Runtime only: release the client runs. Writes are refused (409 RELEASE_OUTDATED) once another release is active.',
  })
  @IsOptional()
  @IsUUID('all')
  releaseId?: string;
}
