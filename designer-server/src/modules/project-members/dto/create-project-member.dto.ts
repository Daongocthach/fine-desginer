import { ApiProperty } from '@nestjs/swagger';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { IsEnum, IsUUID } from 'class-validator';
export class CreateProjectMemberDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() userId: string;
  @ApiProperty({ enum: ProjectPermission })
  @IsEnum(ProjectPermission)
  permission: ProjectPermission;
}
