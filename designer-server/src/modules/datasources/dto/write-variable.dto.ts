import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { VARIABLE_NAME_MAX_LENGTH } from '../internal/internal-variable';
import {
  TAG_VALUE_CONSUMERS,
  type TagValueConsumer,
} from './read-tag-values.dto';

/** Writes an internal variable by name (scripts: `setVar(name, value)`). */
export class WriteVariableDto {
  @ApiProperty({ example: 'weather' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(VARIABLE_NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({
    description:
      'New value: null, or a value of the variable type (number, string, boolean, any JSON for JSON variables).',
  })
  @ValidateIf((dto: WriteVariableDto) => dto.value !== null)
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
