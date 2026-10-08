import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
export class CreateProjectMemberDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() userId: string;
  @ApiProperty({ enum: ProjectPermission })
  @IsEnum(ProjectPermission)
  permission: ProjectPermission;
  /** Lets the new member add other members. Only project ADMINs may grant it. */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canManageMembers?: boolean;
}
