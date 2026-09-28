import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AccessControlService } from './access-control.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRolePermissionDto } from './dto/update-role-permission.dto';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly service: AccessControlService) {}

  @Get('matrix')
  @Permissions('roles.manage')
  getMatrix() {
    return this.service.getMatrix();
  }

  @Get()
  @Permissions('users.manage')
  listRoles() {
    return this.service.listRoles();
  }

  @Post()
  @Permissions('roles.manage')
  createRole(@Body() dto: CreateRoleDto) {
    return this.service.createRole(dto);
  }

  @Put(':roleId/permissions/:permissionId')
  @Permissions('roles.manage')
  setPermission(
    @Param('roleId', ParseUUIDPipe) roleId: string,
    @Param('permissionId', ParseUUIDPipe) permissionId: string,
    @Body() dto: UpdateRolePermissionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setRolePermission(
      roleId,
      permissionId,
      dto.enabled,
      user,
    );
  }
}
