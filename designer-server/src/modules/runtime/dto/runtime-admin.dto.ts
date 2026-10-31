import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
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
  RUNTIME_ACCOUNT_STATUSES,
  type RuntimeAccountStatus,
} from '../../runtime-store/runtime-accounts.store';
import {
  RUNTIME_ACCESS_TOKEN_TTL_MINUTES,
  RUNTIME_PERMISSIONS,
  RUNTIME_REFRESH_TOKEN_TTL_DAYS,
  type RuntimePermission,
} from '../runtime.constants';
import { RUNTIME_EMPLOYEE_CODE_PATTERN } from './runtime-auth.dto';

export class UpdateRuntimeSettingsDto {
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description:
      'Screen of the sign-in design: viewers who may not open a screen are sent there. Must be open to every role.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  loginScreenId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowRegister?: boolean;

  @ApiPropertyOptional({
    description: 'Self-registered accounts wait for approval.',
  })
  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Role of self-registered accounts; null for the first role.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  defaultRoleId?: string | null;

  @ApiPropertyOptional({
    minimum: RUNTIME_ACCESS_TOKEN_TTL_MINUTES.min,
    maximum: RUNTIME_ACCESS_TOKEN_TTL_MINUTES.max,
  })
  @IsOptional()
  @IsInt()
  @Min(RUNTIME_ACCESS_TOKEN_TTL_MINUTES.min)
  @Max(RUNTIME_ACCESS_TOKEN_TTL_MINUTES.max)
  accessTokenTtlMinutes?: number;

  @ApiPropertyOptional({
    minimum: RUNTIME_REFRESH_TOKEN_TTL_DAYS.min,
    maximum: RUNTIME_REFRESH_TOKEN_TTL_DAYS.max,
  })
  @IsOptional()
  @IsInt()
  @Min(RUNTIME_REFRESH_TOKEN_TTL_DAYS.min)
  @Max(RUNTIME_REFRESH_TOKEN_TTL_DAYS.max)
  refreshTokenTtlDays?: number;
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

  @ApiPropertyOptional({ enum: RUNTIME_PERMISSIONS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(RUNTIME_PERMISSIONS, { each: true })
  permissions?: RuntimePermission[];

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  startupScreenId?: string | null;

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

  @ApiPropertyOptional({ enum: RUNTIME_PERMISSIONS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(RUNTIME_PERMISSIONS, { each: true })
  permissions?: RuntimePermission[];

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all')
  startupScreenId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  sortOrder?: number;
}

export class CreateRuntimeUserDto {
  @ApiProperty({ example: 'NV001', description: 'Employee code (MSNV)' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Matches(RUNTIME_EMPLOYEE_CODE_PATTERN, {
    message: 'employeeCode may only contain letters, digits, ".", "_" and "-"',
  })
  employeeCode: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  department?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  workshop?: string | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  roleId: string;

  @ApiPropertyOptional({ enum: RUNTIME_ACCOUNT_STATUSES, default: 'ACTIVE' })
  @IsOptional()
  @IsIn(RUNTIME_ACCOUNT_STATUSES)
  status?: RuntimeAccountStatus;
}

export class UpdateRuntimeUserDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  department?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  workshop?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  roleId?: string;

  @ApiPropertyOptional({
    enum: RUNTIME_ACCOUNT_STATUSES,
    description:
      'PENDING → ACTIVE approves; LOCKED signs the account out everywhere.',
  })
  @IsOptional()
  @IsIn(RUNTIME_ACCOUNT_STATUSES)
  status?: RuntimeAccountStatus;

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
