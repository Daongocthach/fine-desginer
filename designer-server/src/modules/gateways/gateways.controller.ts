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
import { CreateGatewayDto } from './dto/create-gateway.dto';
import { UpdateGatewayDto } from './dto/update-gateway.dto';
import { GatewaysService } from './gateways.service';
@ApiTags('Gateways')
@ApiBearerAuth()
@Controller('gateways')
export class GatewaysController {
  constructor(private readonly service: GatewaysService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() @ProjectAccess(ProjectPermission.ADMIN, 'gateway') create(
    @Body() dto: CreateGatewayDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'gateway') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.ADMIN, 'gateway') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGatewayDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.ADMIN, 'gateway') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
