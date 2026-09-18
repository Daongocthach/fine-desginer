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
import { Roles } from '../../common/decorators/roles.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { Role } from '../../common/enums/role.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() @Roles(Role.ADMIN, Role.ENGINEER) create(
    @Body() dto: CreateProjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(dto, user);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'project') findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.findOne(id, user);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.ADMIN, 'project') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.ADMIN, 'project') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
  @Get(':id/gateways')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  gateways(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.gateways(id);
  }
  @Get(':id/datasources')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  datasources(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.datasources(id);
  }
  @Get(':id/tags') @ProjectAccess(ProjectPermission.VIEW, 'project') tags(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.tags(id);
  }
  @Get(':id/screens') @ProjectAccess(ProjectPermission.VIEW, 'project') screens(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.screens(id);
  }
}
