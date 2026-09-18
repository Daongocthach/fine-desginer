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
import { CreateWidgetActionDto } from './dto/create-widget-action.dto';
import { UpdateWidgetActionDto } from './dto/update-widget-action.dto';
import { WidgetActionsService } from './widget-actions.service';
@ApiTags('Widget Actions')
@ApiBearerAuth()
@Controller('widget-actions')
export class WidgetActionsController {
  constructor(private readonly service: WidgetActionsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() @ProjectAccess(ProjectPermission.EDIT, 'widgetAction') create(
    @Body() dto: CreateWidgetActionDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'widgetAction') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.EDIT, 'widgetAction') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWidgetActionDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'widgetAction') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
