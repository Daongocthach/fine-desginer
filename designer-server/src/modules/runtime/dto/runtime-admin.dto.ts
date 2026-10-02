import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  RUNTIME_AUTH_MODES,
  RUNTIME_USER_STATUSES,
  type RuntimeAuthMode,
  type RuntimeUserStatus,
} from '../runtime.constants';
import { RUNTIME_USERNAME_PATTERN } from './runtime-auth.dto';

export class UpdateRuntimeSettingsDto {
  @ApiPropertyOptional({ enum: RUNTIME_AUTH_MODES })
  @IsOptional()
  @IsIn(RUNTIME_AUTH_MODES)
  mode?: RuntimeAuthMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowRegister?: boolean;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Role of self-registered accounts; null for the first role.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  defaultRoleId?: string | null;
}

export class CreateRuntimeRoleDto {
  @ApiProperty({
    example: 'MAINTENANCE',
    description: 'Upper-case letters, digits and _',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Matches(/^[A-Za-z][A-Za-z0-9_]*$/, {
    message:
      'code must start with a letter and contain only letters, digits and _',
  })
  code: string;

  @ApiProperty({ example: 'Maintenance' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canWrite?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class UpdateRuntimeRoleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canWrite?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class CreateRuntimeUserDto {
  @ApiProperty({ example: 'operator1' })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  @Matches(RUNTIME_USERNAME_PATTERN, {
    message: 'username may only contain letters, digits, ".", "_" and "-"',
  })
  username: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  displayName?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  roleId: string;

  @ApiPropertyOptional({ enum: RUNTIME_USER_STATUSES, default: 'ACTIVE' })
  @IsOptional()
  @IsIn(RUNTIME_USER_STATUSES)
  status?: RuntimeUserStatus;
}

export class UpdateRuntimeUserDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  displayName?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  roleId?: string;

  @ApiPropertyOptional({ enum: RUNTIME_USER_STATUSES })
  @IsOptional()
  @IsIn(RUNTIME_USER_STATUSES)
  status?: RuntimeUserStatus;

  @ApiPropertyOptional({
    minLength: 6,
    description: 'New password; signs the account out everywhere.',
  })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password?: string;
}
