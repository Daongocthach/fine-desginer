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
import { WidgetBindingsService } from './widget-bindings.service';

/** Read-only access to the binding projection of screen documents. */
@ApiTags('Widget Bindings')
@ApiBearerAuth()
@Controller('widget-bindings')
export class WidgetBindingsController {
  constructor(private readonly service: WidgetBindingsService) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post() create(): never {
    throw legacyWriteGone();
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'widgetBinding') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widgetBinding')
  update(): never {
    throw legacyWriteGone();
  }
  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widgetBinding')
  remove(): never {
    throw legacyWriteGone();
  }
}
