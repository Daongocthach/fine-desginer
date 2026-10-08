import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
export class UpdateProjectMemberDto {
  @ApiPropertyOptional({ enum: ProjectPermission })
  @IsOptional()
  @IsEnum(ProjectPermission)
  permission?: ProjectPermission;

  /** Lets the member add other members. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canManageMembers?: boolean;
}
