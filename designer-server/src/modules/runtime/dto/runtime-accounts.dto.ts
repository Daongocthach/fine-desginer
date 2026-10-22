import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  RUNTIME_ACCOUNT_STATUSES,
  type RuntimeAccountStatus,
} from '../../runtime-store/runtime-accounts.store';

/** Changes a runtime role with `users.manage` may make to another account. */
export class UpdateRuntimeAccountDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all')
  roleId?: string;

  @ApiPropertyOptional({ enum: RUNTIME_ACCOUNT_STATUSES })
  @IsOptional()
  @IsIn(RUNTIME_ACCOUNT_STATUSES)
  status?: RuntimeAccountStatus;

  @ApiPropertyOptional({ minLength: 6 })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password?: string;
}
