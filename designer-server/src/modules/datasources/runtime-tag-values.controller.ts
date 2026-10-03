import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { RuntimeAccessService } from '../runtime/runtime-access.service';
import {
  CurrentRuntimeViewer,
  RuntimeViewerGuard,
} from '../runtime/runtime-viewer.guard';
import type { RuntimeViewer } from '../runtime/runtime-viewer.interface';
import { ReadTagValuesDto } from './dto/read-tag-values.dto';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import { TagValuesService } from './tag-values.service';
import { TagWriteService } from './tag-write.service';

/**
 * Live tag values for the runtime page. Restricted viewers only read the tags
 * of the widgets their role sees and only write the tags those widgets write.
 * The consumer is always `runtime` (project must be RUNNING).
 */
@ApiTags('Runtime')
@ApiBearerAuth()
@Public()
@UseGuards(RuntimeViewerGuard)
@Controller('runtime/:projectId/tag-values')
export class RuntimeTagValuesController {
  constructor(
    private readonly values: TagValuesService,
    private readonly writer: TagWriteService,
    private readonly access: RuntimeAccessService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Latest values of the visible tags (polling fallback of the WebSocket)',
  })
  async read(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: ReadTagValuesDto,
  ) {
    const allowed = await this.access.tagAccess(viewer);
    const tagIds = allowed
      ? dto.tagIds.filter((id) => allowed.readableTagIds.has(id))
      : dto.tagIds;
    return this.values.read(viewer.projectId, {
      tagIds,
      mode: 'live',
      consumer: 'runtime',
    });
  }

  @Post('write')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Write a tag from a runtime widget the viewer sees',
  })
  async write(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: WriteTagValueDto,
  ) {
    if (!viewer.canWrite)
      throw new ForbiddenException('Your role cannot write tags');
    const { releaseId, ...write } = dto;
    // An old tab must not write with the rules of a release it does not show.
    await this.access.assertActiveRelease(viewer.projectId, releaseId);
    const allowed = await this.access.tagAccess(viewer);
    if (allowed && !allowed.writableTagIds.has(dto.tagId))
      throw new ForbiddenException(
        'No widget visible to your role writes this tag',
      );
    return this.writer.write(
      viewer.projectId,
      { ...write, consumer: 'runtime' },
      viewer.userId,
    );
  }
}
