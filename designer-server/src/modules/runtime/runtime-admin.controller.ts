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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateRuntimeRoleDto,
  CreateRuntimeUserDto,
  UpdateRuntimeRoleDto,
  UpdateRuntimeSettingsDto,
  UpdateRuntimeUserDto,
} from './dto/runtime-admin.dto';
import { RuntimeLoginDto } from './dto/runtime-auth.dto';
import { RuntimeAdminService } from './runtime-admin.service';

/**
 * Runtime access of a project, managed from the designer. Reading the roles
 * needs VIEW (the widget and screen property panels list them) and so does
 * signing the preview in as a test account; everything else needs project
 * ADMIN. Settings and roles apply when published; accounts apply at once.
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
  @ApiOperation({
    summary:
      'Runtime sign-in screen, self-registration and token lifetimes (applied when published)',
  })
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

  @Get('users/organization')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({
    summary: 'Departments and workshops already used by accounts',
  })
  organization(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.organization(projectId);
  }

  @Get('users/:userId/events')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Recent sign-in events of a runtime account' })
  userEvents(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.service.userEvents(projectId, userId);
  }

  @Post('preview-login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary:
      'Check a test runtime account for the designer preview (no runtime token is issued)',
  })
  previewLogin(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeLoginDto,
  ) {
    return this.service.previewLogin(projectId, dto);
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
      'Approve, lock, change role or reset the password of a runtime account',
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
