import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { RuntimePublicationService } from '../runtime/runtime-publication.service';
import { AlarmsService } from './alarms.service';
import {
  AckAlarmsDto,
  AlarmEventsQueryDto,
  TagHistoryQueryDto,
  TagMonitoringDto,
} from './monitoring.dto';

@ApiTags('Alarms & history')
@ApiBearerAuth()
@Controller('projects/:projectId')
export class MonitoringController {
  constructor(private readonly alarms: AlarmsService) {}

  @Get('monitoring')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Tags with alarms (count) and historized tags' })
  overview(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.alarms.projectMonitoring(projectId);
  }

  @Get('tags/:tagId/monitoring')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Alarm and history settings of a tag' })
  tagMonitoring(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('tagId', ParseUUIDPipe) tagId: string,
  ) {
    return this.alarms.tagMonitoring(projectId, tagId);
  }

  @Put('tags/:tagId/monitoring')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Replaces the alarms and history settings of a tag',
  })
  saveTagMonitoring(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('tagId', ParseUUIDPipe) tagId: string,
    @Body() dto: TagMonitoringDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.alarms.saveTagMonitoring(projectId, tagId, dto, {
      id: user.id,
      name: user.username,
    });
  }

  @Get('alarms')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary: 'Active alarms (not cleared or not acknowledged) or alarm history',
  })
  events(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: AlarmEventsQueryDto,
  ) {
    return this.alarms.events(projectId, query);
  }

  @Post('alarms/ack')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({ summary: 'Acknowledges alarm events' })
  acknowledge(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AckAlarmsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.alarms.acknowledge(projectId, dto.eventIds, {
      id: user.id,
      name: user.username,
    });
  }

  @Get('tag-history')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Historian samples of tags in a time range' })
  history(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TagHistoryQueryDto,
  ) {
    return this.alarms.history(projectId, query);
  }
}

/** Public alarms and history of a published project. */
@ApiTags('Runtime')
@Public()
@Controller('runtime/:projectId')
export class RuntimeMonitoringController {
  constructor(
    private readonly alarms: AlarmsService,
    private readonly access: RuntimePublicationService,
  ) {}

  @Get('alarms')
  @ApiOperation({
    summary: 'Active alarms or alarm history of the running project',
  })
  async events(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: AlarmEventsQueryDto,
  ) {
    await this.access.assertPublished(projectId);
    return this.alarms.events(projectId, query);
  }

  @Post('alarms/ack')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Acknowledges alarm events (any published runtime)',
  })
  async acknowledge(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AckAlarmsDto,
  ) {
    await this.access.assertPublished(projectId);
    return this.alarms.acknowledge(projectId, dto.eventIds, {
      name: 'runtime',
    });
  }

  @Get('tag-history')
  @ApiOperation({
    summary: 'Historian samples of the project tags',
  })
  async history(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TagHistoryQueryDto,
  ) {
    await this.access.assertPublished(projectId);
    const tagIds = query.tagIds;
    return this.alarms.history(projectId, { ...query, tagIds });
  }
}
