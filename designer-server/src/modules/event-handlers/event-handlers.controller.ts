import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateEventHandlerDto,
  EventHandlerDto,
  ReplaceEventHandlersDto,
} from './dto/event-handler.dto';
import { EventHandlersService } from './event-handlers.service';

@ApiTags('Event handlers')
@ApiBearerAuth()
@Controller('projects/:projectId/event-handlers')
export class EventHandlersController {
  constructor(private readonly service: EventHandlersService) {}

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiQuery({
    name: 'screenId',
    required: false,
    description: 'A screen id, or "project" for project-level handlers',
  })
  list(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query('screenId') screenId?: string,
  ) {
    return this.service.list(
      projectId,
      screenId === undefined
        ? undefined
        : screenId === 'project'
          ? null
          : screenId,
    );
  }

  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateEventHandlerDto,
  ) {
    return this.service.create(projectId, dto);
  }

  @Put()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  replace(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReplaceEventHandlersDto,
  ) {
    return this.service.replace(projectId, dto);
  }

  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EventHandlerDto,
  ) {
    return this.service.update(projectId, id, dto);
  }

  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(projectId, id);
  }
}
