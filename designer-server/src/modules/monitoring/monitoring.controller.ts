import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeAccessService } from '../runtime/runtime-access.service';
import {
  CurrentRuntimeViewer,
  RuntimeViewerGuard,
} from '../runtime/runtime-viewer.guard';
import type { RuntimeViewer } from '../runtime/runtime-viewer.interface';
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

/** Alarms and history for the runtime page (any viewer reads, writers acknowledge). */
@ApiTags('Runtime')
@ApiBearerAuth()
@Public()
@UseGuards(RuntimeViewerGuard)
@Controller('runtime/:projectId')
export class RuntimeMonitoringController {
  constructor(
    private readonly alarms: AlarmsService,
    private readonly access: RuntimeAccessService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('alarms')
  @ApiOperation({
    summary: 'Active alarms or alarm history of the running project',
  })
  events(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Query() query: AlarmEventsQueryDto,
  ) {
    return this.alarms.events(viewer.projectId, query);
  }

  @Post('alarms/ack')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Acknowledges alarm events (viewers that may write)',
  })
  async acknowledge(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: AckAlarmsDto,
  ) {
    if (!viewer.canWrite)
      throw new ForbiddenException('Your role cannot acknowledge alarms');
    return this.alarms.acknowledge(viewer.projectId, dto.eventIds, {
      id: viewer.userId,
      name: await this.viewerName(viewer),
    });
  }

  @Get('tag-history')
  @ApiOperation({
    summary: 'Historian samples of the tags the viewer may read',
  })
  async history(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Query() query: TagHistoryQueryDto,
  ) {
    const tagIds = await this.access.readableTagIds(viewer, query.tagIds);
    return this.alarms.history(viewer.projectId, { ...query, tagIds });
  }

  private async viewerName(viewer: RuntimeViewer): Promise<string> {
    if (!viewer.userId) return 'anonymous';
    if (viewer.kind === 'runtime') {
      const user = await this.prisma.projectRuntimeUser.findUnique({
        where: { id: viewer.userId },
        select: { username: true, displayName: true },
      });
      return user?.displayName || user?.username || 'runtime';
    }
    const user = await this.prisma.user.findUnique({
      where: { id: viewer.userId },
      select: { username: true, displayName: true },
    });
    return user?.displayName || user?.username || 'designer';
  }
}
