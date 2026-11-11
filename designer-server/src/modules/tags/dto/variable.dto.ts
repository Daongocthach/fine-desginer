import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  VARIABLE_DATA_TYPES,
  VARIABLE_NAME_MAX_LENGTH,
  VARIABLE_NAME_PATTERN,
  VARIABLE_SCOPES,
  type VariableScope,
} from '../../datasources/internal/internal-variable';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const NAME_MESSAGE =
  'name must start with a letter or _ and contain only letters, digits, _ or .';

/** A variable has a name, a data type and a scope; its value starts as null. */
export class CreateVariableDto {
  @ApiProperty({ example: 'weather' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(VARIABLE_NAME_MAX_LENGTH)
  @Matches(VARIABLE_NAME_PATTERN, { message: NAME_MESSAGE })
  name: string;

  @ApiProperty({ enum: VARIABLE_DATA_TYPES, example: 'JSON' })
  @Transform(upper)
  @IsIn(VARIABLE_DATA_TYPES)
  dataType: string;

  @ApiPropertyOptional({ enum: VARIABLE_SCOPES, default: 'PROJECT' })
  @Transform(upper)
  @IsOptional()
  @IsIn(VARIABLE_SCOPES)
  scope?: VariableScope;
}

/** Changing the data type or the scope resets the value to null. */
export class UpdateVariableDto {
  @ApiPropertyOptional({ example: 'weather' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(VARIABLE_NAME_MAX_LENGTH)
  @Matches(VARIABLE_NAME_PATTERN, { message: NAME_MESSAGE })
  name?: string;

  @ApiPropertyOptional({ enum: VARIABLE_DATA_TYPES })
  @Transform(upper)
  @IsOptional()
  @IsIn(VARIABLE_DATA_TYPES)
  dataType?: string;

  @ApiPropertyOptional({ enum: VARIABLE_SCOPES })
  @Transform(upper)
  @IsOptional()
  @IsIn(VARIABLE_SCOPES)
  scope?: VariableScope;
}
