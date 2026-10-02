import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateRuntimeRoleDto,
  CreateRuntimeUserDto,
  UpdateRuntimeRoleDto,
  UpdateRuntimeSettingsDto,
  UpdateRuntimeUserDto,
} from './dto/runtime-admin.dto';
import { RuntimeAdminService } from './runtime-admin.service';

/**
 * Runtime access of a project, managed from the designer. Reading the roles
 * needs VIEW (the widget property panel lists them); everything else needs
 * project ADMIN.
 */
@ApiTags('Runtime access')
@ApiBearerAuth()
@Controller('projects/:projectId/runtime')
export class RuntimeAdminController {
  constructor(private readonly service: RuntimeAdminService) {}

  @Get('settings')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  settings(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.settings(projectId);
  }

  @Patch('settings')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Runtime sign-in mode and self-registration' })
  updateSettings(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateRuntimeSettingsDto,
  ) {
    return this.service.updateSettings(projectId, dto);
  }

  @Get('roles')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  roles(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.roles(projectId);
  }

  @Post('roles')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  createRole(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateRuntimeRoleDto,
  ) {
    return this.service.createRole(projectId, dto);
  }

  @Patch('roles/:roleId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  updateRole(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
    @Body() dto: UpdateRuntimeRoleDto,
  ) {
    return this.service.updateRole(projectId, roleId, dto);
  }

  @Delete('roles/:roleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  deleteRole(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
  ) {
    return this.service.deleteRole(projectId, roleId);
  }

  @Get('users')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  users(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.users(projectId);
  }

  @Post('users')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  createUser(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateRuntimeUserDto,
  ) {
    return this.service.createUser(projectId, dto);
  }

  @Patch('users/:userId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({
    summary:
      'Approve, disable, change role or reset the password of a runtime account',
  })
  updateUser(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateRuntimeUserDto,
  ) {
    return this.service.updateUser(projectId, userId, dto);
  }

  @Delete('users/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  deleteUser(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.service.deleteUser(projectId, userId);
  }
}
