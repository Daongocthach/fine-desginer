import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { VARIABLE_NAME_MAX_LENGTH } from '../internal/internal-variable';
import {
  TAG_VALUE_CONSUMERS,
  type TagValueConsumer,
} from './read-tag-values.dto';

/** Reads an internal variable by name (scripts: `getVar(name)`). */
export class ReadVariableDto {
  @ApiProperty({ example: 'weather' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(VARIABLE_NAME_MAX_LENGTH)
  name: string;

  @ApiPropertyOptional({ enum: TAG_VALUE_CONSUMERS, default: 'designer' })
  @IsOptional()
  @IsIn(TAG_VALUE_CONSUMERS)
  consumer?: TagValueConsumer;
}
