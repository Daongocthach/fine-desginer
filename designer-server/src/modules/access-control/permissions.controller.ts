import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AccessControlService } from './access-control.service';
import { CreatePermissionDto } from './dto/create-permission.dto';

@ApiTags('Permissions')
@ApiBearerAuth()
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly service: AccessControlService) {}

  @Post()
  @Permissions('roles.manage')
  createPermission(@Body() dto: CreatePermissionDto) {
    return this.service.createPermission(dto);
  }
}
