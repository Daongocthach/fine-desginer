import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateProjectMemberDto } from './dto/create-project-member.dto';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto';
import { ProjectMembersService } from './project-members.service';
@ApiTags('Project Members')
@ApiBearerAuth()
@Controller('project-members')
export class ProjectMembersController {
  constructor(private readonly service: ProjectMembersService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() @ProjectAccess(ProjectPermission.ADMIN, 'projectMember') create(
    @Body() dto: CreateProjectMemberDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'projectMember') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.ADMIN, 'projectMember') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectMemberDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id')
  @ProjectAccess(ProjectPermission.ADMIN, 'projectMember')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
