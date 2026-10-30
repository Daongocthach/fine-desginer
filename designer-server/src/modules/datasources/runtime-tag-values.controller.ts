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
import { assertWithinWriteLimits } from '../runtime/write-limits';
import { ReadTagValuesDto } from './dto/read-tag-values.dto';
import { ReadVariableDto } from './dto/read-variable.dto';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import { WriteTagValuesDto } from './dto/write-tag-values.dto';
import { WriteVariableDto } from './dto/write-variable.dto';
import { TagValuesService } from './tag-values.service';
import { TagWriteService } from './tag-write.service';

/**
 * Live tag values for the runtime page. Restricted viewers only read the tags
 * of the widgets their role sees and only write the tags those widgets write.
 * Numeric writes stay within the min/max of those widgets (every viewer).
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
    const tagIds = await this.access.readableTagIds(viewer, dto.tagIds);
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
    if (!allowed.writableTagIds.has(dto.tagId))
      throw new ForbiddenException(
        'No widget visible to your role writes this tag',
      );
    assertWithinWriteLimits(
      await this.access.writeLimits(viewer),
      dto.tagId,
      dto.value,
    );
    return this.writer.write(
      viewer.projectId,
      { ...write, consumer: 'runtime' },
      viewer.userId,
    );
  }

  /**
   * Several tags at once, each under the rules of /write. A tag the viewer
   * may not write (or a value over its limits) refuses the whole request.
   */
  @Post('write-many')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Write several tags from runtime widgets the viewer sees',
  })
  async writeMany(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: WriteTagValuesDto,
  ) {
    if (!viewer.canWrite)
      throw new ForbiddenException('Your role cannot write tags');
    await this.access.assertActiveRelease(viewer.projectId, dto.releaseId);
    const allowed = await this.access.tagAccess(viewer);
    const limits = await this.access.writeLimits(viewer);
    for (const write of dto.writes) {
      if (!allowed.writableTagIds.has(write.tagId))
        throw new ForbiddenException(
          'No widget visible to your role writes this tag',
        );
      assertWithinWriteLimits(limits, write.tagId, write.value);
    }
    return this.writer.writeMany(
      viewer.projectId,
      dto.writes.map(({ tagId, value }) => ({
        tagId,
        value,
        consumer: 'runtime',
      })),
      viewer.userId,
    );
  }

  /**
   * Scripts of the published screens write internal variables by name. Any
   * variable of the project may be written by a viewer whose role can write;
   * variables never reach equipment.
   */
  @Post('variables')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Write an internal variable from a runtime script' })
  async writeVariable(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: WriteVariableDto,
  ) {
    if (!viewer.canWrite)
      throw new ForbiddenException('Your role cannot write tags');
    const { releaseId, ...write } = dto;
    await this.access.assertActiveRelease(viewer.projectId, releaseId);
    return this.writer.writeVariable(
      viewer.projectId,
      { ...write, consumer: 'runtime' },
      viewer.userId,
    );
  }

  /**
   * Scripts of the published screens read internal variables by name. Like
   * writes, any variable of the project may be read by a runtime viewer;
   * variables never hold equipment values.
   */
  @Post('variables/read')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Read an internal variable from a runtime script' })
  async readVariable(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Body() dto: ReadVariableDto,
  ) {
    const tagId = await this.writer.variableId(viewer.projectId, dto.name);
    const response = await this.values.read(viewer.projectId, {
      tagIds: [tagId],
      mode: 'live',
      consumer: 'runtime',
    });
    return {
      name: dto.name,
      tagId,
      ...(response.values[tagId] ?? { value: null }),
    };
  }
}
