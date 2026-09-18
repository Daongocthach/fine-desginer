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
import { CreateWidgetBindingDto } from './dto/create-widget-binding.dto';
import { UpdateWidgetBindingDto } from './dto/update-widget-binding.dto';
import { WidgetBindingsService } from './widget-bindings.service';
@ApiTags('Widget Bindings')
@ApiBearerAuth()
@Controller('widget-bindings')
export class WidgetBindingsController {
  constructor(private readonly service: WidgetBindingsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() @ProjectAccess(ProjectPermission.EDIT, 'widgetBinding') create(
    @Body() dto: CreateWidgetBindingDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'widgetBinding') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.EDIT, 'widgetBinding') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWidgetBindingDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'widgetBinding') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
