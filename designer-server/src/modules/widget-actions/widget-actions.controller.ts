import {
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
import { legacyWriteGone } from '../../common/http/legacy-write-gone';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { WidgetActionsService } from './widget-actions.service';

/** Read-only access to the action projection of screen documents. */
@ApiTags('Widget Actions')
@ApiBearerAuth()
@Controller('widget-actions')
export class WidgetActionsController {
  constructor(private readonly service: WidgetActionsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() create(): never {
    throw legacyWriteGone();
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'widgetAction') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widgetAction')
  update(): never {
    throw legacyWriteGone();
  }
  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widgetAction')
  remove(): never {
    throw legacyWriteGone();
  }
}
