import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { legacyWriteGone } from '../../common/http/legacy-write-gone';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ListWidgetsQueryDto } from './dto/list-widgets-query.dto';
import { WidgetsService } from './widgets.service';

/** Read-only access to the widget projection of screen documents. */
@ApiTags('Widgets')
@ApiBearerAuth()
@Controller('widgets')
export class WidgetsController {
  constructor(private readonly service: WidgetsService) {}
  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListWidgetsQueryDto) {
    return this.service.findAll(user, query.screenId);
  }
  @Post() create(): never {
    throw legacyWriteGone();
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'widget') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widget')
  update(): never {
    throw legacyWriteGone();
  }
  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'widget')
  remove(): never {
    throw legacyWriteGone();
  }
}
