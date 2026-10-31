import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDivisibleBy,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CONNECTION_HOST_MAX_LENGTH,
  CONNECTION_NAME_MAX_LENGTH,
  DATABASE_NAME_MAX_LENGTH,
  DATABASE_PASSWORD_MAX_LENGTH,
  DATABASE_SEARCH_MAX_LENGTH,
  DATABASE_TYPES,
  DATABASE_USERNAME_MAX_LENGTH,
  DatabaseType,
} from '../database-connections.constants';
import { IsDatabaseHost } from '../validation/database-host';

export const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const trimToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class DatabaseConnectionConfigDto {
  @ApiProperty({ enum: DATABASE_TYPES })
  @IsIn(DATABASE_TYPES)
  type!: DatabaseType;

  @ApiProperty({ maxLength: CONNECTION_HOST_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_HOST_MAX_LENGTH)
  @IsDatabaseHost()
  host!: string;

  @ApiProperty({ minimum: 1, maximum: 65535 })
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @ApiProperty({ maxLength: DATABASE_NAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_NAME_MAX_LENGTH)
  databaseName!: string;

  @ApiProperty({ maxLength: DATABASE_USERNAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_USERNAME_MAX_LENGTH)
  username!: string;

  @ApiPropertyOptional({ default: false })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsEnabled?: boolean;

  @ApiPropertyOptional({ default: true })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsVerifyCertificate?: boolean;

  @ApiPropertyOptional({
    default: 10000,
    description:
      'Whole seconds expressed in milliseconds (1000–60000, multiple of 1000)',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1000)
  @Max(60000)
  @IsDivisibleBy(1000)
  connectTimeoutMs?: number;
}

export class CreateDatabaseConnectionDto extends DatabaseConnectionConfigDto {
  @ApiProperty({ maxLength: CONNECTION_NAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_NAME_MAX_LENGTH)
  name!: string;

  @ApiProperty({
    format: 'password',
    writeOnly: true,
    maxLength: DATABASE_PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password!: string;
}

export class UpdateDatabaseConnectionDto {
  @ApiPropertyOptional({ maxLength: CONNECTION_NAME_MAX_LENGTH })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ enum: DATABASE_TYPES })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(DATABASE_TYPES)
  type?: DatabaseType;

  @ApiPropertyOptional({ maxLength: CONNECTION_HOST_MAX_LENGTH })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_HOST_MAX_LENGTH)
  @IsDatabaseHost()
  host?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 65535 })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;

  @ApiPropertyOptional({ maxLength: DATABASE_NAME_MAX_LENGTH })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_NAME_MAX_LENGTH)
  databaseName?: string;

  @ApiPropertyOptional({ maxLength: DATABASE_USERNAME_MAX_LENGTH })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_USERNAME_MAX_LENGTH)
  username?: string;

  @ApiPropertyOptional({
    format: 'password',
    writeOnly: true,
    maxLength: DATABASE_PASSWORD_MAX_LENGTH,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsEnabled?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsVerifyCertificate?: boolean;

  @ApiPropertyOptional({
    description:
      'Whole seconds expressed in milliseconds (1000–60000, multiple of 1000)',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1000)
  @Max(60000)
  @IsDivisibleBy(1000)
  connectTimeoutMs?: number;
}

export class RequiredConnectionConfigDto {
  @ApiProperty({ enum: DATABASE_TYPES })
  @IsIn(DATABASE_TYPES)
  type!: DatabaseType;

  @ApiProperty({ maxLength: CONNECTION_HOST_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_HOST_MAX_LENGTH)
  @IsDatabaseHost()
  host!: string;

  @ApiProperty({ minimum: 1, maximum: 65535 })
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @ApiProperty({ maxLength: DATABASE_NAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_NAME_MAX_LENGTH)
  databaseName!: string;

  @ApiProperty({ maxLength: DATABASE_USERNAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_USERNAME_MAX_LENGTH)
  username!: string;

  @ApiProperty({ required: true })
  @IsBoolean()
  tlsEnabled!: boolean;

  @ApiProperty({ required: true })
  @IsBoolean()
  tlsVerifyCertificate!: boolean;

  @ApiProperty({
    required: true,
    description:
      'Whole seconds expressed in milliseconds (1000–60000, multiple of 1000)',
  })
  @IsInt()
  @Min(1000)
  @Max(60000)
  @IsDivisibleBy(1000)
  connectTimeoutMs!: number;
}

export class DraftDatabaseConnectionTestDto extends DatabaseConnectionConfigDto {
  @ApiProperty({
    format: 'password',
    writeOnly: true,
    maxLength: DATABASE_PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password!: string;
}

export class DatabaseConnectionTestOverrideDto extends RequiredConnectionConfigDto {
  @ApiPropertyOptional({
    format: 'password',
    writeOnly: true,
    description: 'Omit to use the saved password',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password?: string;
}

export class SavedDatabaseConnectionTestDto {
  @ApiPropertyOptional({
    type: () => DatabaseConnectionTestOverrideDto,
    description:
      'Provide to test unsaved configuration without recording results',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DatabaseConnectionTestOverrideDto)
  override?: DatabaseConnectionTestOverrideDto;
}

/** Server settings used to list databases before one is chosen. */
export class DatabaseListConfigDto {
  @ApiProperty({ enum: DATABASE_TYPES })
  @IsIn(DATABASE_TYPES)
  type!: DatabaseType;

  @ApiProperty({ maxLength: CONNECTION_HOST_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(CONNECTION_HOST_MAX_LENGTH)
  @IsDatabaseHost()
  host!: string;

  @ApiProperty({ minimum: 1, maximum: 65535 })
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @ApiProperty({ maxLength: DATABASE_USERNAME_MAX_LENGTH })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_USERNAME_MAX_LENGTH)
  username!: string;

  @ApiPropertyOptional({
    maxLength: DATABASE_NAME_MAX_LENGTH,
    description:
      'Database to log in to first; the server default is tried next',
  })
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(DATABASE_NAME_MAX_LENGTH)
  databaseName?: string;

  @ApiPropertyOptional({ default: false })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsEnabled?: boolean;

  @ApiPropertyOptional({ default: true })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  tlsVerifyCertificate?: boolean;

  @ApiPropertyOptional({
    default: 10000,
    description:
      'Whole seconds expressed in milliseconds (1000–60000, multiple of 1000)',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1000)
  @Max(60000)
  @IsDivisibleBy(1000)
  connectTimeoutMs?: number;
}

export class DraftDatabaseListDto extends DatabaseListConfigDto {
  @ApiProperty({
    format: 'password',
    writeOnly: true,
    maxLength: DATABASE_PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password!: string;
}

export class SavedDatabaseListDto extends DatabaseListConfigDto {
  @ApiPropertyOptional({
    format: 'password',
    writeOnly: true,
    description: 'Omit to use the saved password',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(DATABASE_PASSWORD_MAX_LENGTH)
  password?: string;
}

export class DatabaseConnectionListQueryDto {
  @ApiPropertyOptional({ maxLength: DATABASE_SEARCH_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(DATABASE_SEARCH_MAX_LENGTH)
  q?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset: number = 0;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
