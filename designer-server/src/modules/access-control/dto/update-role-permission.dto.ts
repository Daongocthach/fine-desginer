import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateRolePermissionDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}
