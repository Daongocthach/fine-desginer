import { ApiProperty } from '@nestjs/swagger';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { IsEnum } from 'class-validator';
export class UpdateProjectMemberDto {
  @ApiProperty({ enum: ProjectPermission })
  @IsEnum(ProjectPermission)
  permission: ProjectPermission;
}
