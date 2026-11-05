import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { RuntimePublicationService } from '../runtime/runtime-publication.service';
import { assertWithinWriteLimits } from '../runtime/write-limits';
import { ReadTagValuesDto } from './dto/read-tag-values.dto';
import { ReadVariableDto } from './dto/read-variable.dto';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import { WriteTagValuesDto } from './dto/write-tag-values.dto';
import { WriteVariableDto } from './dto/write-variable.dto';
import { TagValuesService } from './tag-values.service';
import { TagWriteService } from './tag-write.service';

/** Published runtime tag I/O without accounts. Numeric/release/rate limits remain enforced. */
@ApiTags('Runtime')
@Public()
@Controller('runtime/:projectId/tag-values')
export class RuntimeTagValuesController {
  constructor(
    private readonly values: TagValuesService,
    private readonly writer: TagWriteService,
    private readonly access: RuntimePublicationService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Latest values of the project tags (polling fallback of the WebSocket)',
  })
  async read(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReadTagValuesDto,
  ) {
    await this.access.assertPublished(projectId);
    const tagIds = dto.tagIds;
    return this.values.read(projectId, {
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
    summary: 'Write a tag from a runtime widget the publication contains',
  })
  async write(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteTagValueDto,
  ) {
    const { releaseId, ...write } = dto;
    // An old tab must not write with the rules of a release it does not show.
    await this.access.assertActiveRelease(projectId, releaseId);
    assertWithinWriteLimits(
      await this.access.writeLimits(projectId),
      dto.tagId,
      dto.value,
    );
    return this.writer.write(projectId, { ...write, consumer: 'runtime' });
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
    summary: 'Write several tags from runtime widgets the publication contains',
  })
  async writeMany(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteTagValuesDto,
  ) {
    await this.access.assertActiveRelease(projectId, dto.releaseId);
    const limits = await this.access.writeLimits(projectId);
    for (const write of dto.writes)
      assertWithinWriteLimits(limits, write.tagId, write.value);
    return this.writer.writeMany(
      projectId,
      dto.writes.map(({ tagId, value }) => ({
        tagId,
        value,
        consumer: 'runtime',
      })),
    );
  }

  /**
   * Scripts of the published screens write internal variables by name. Any
   * variable of the project may be written by a viewer opening this published project;
   * variables never reach equipment.
   */
  @Post('variables')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Write an internal variable from a runtime script' })
  async writeVariable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: WriteVariableDto,
  ) {
    const { releaseId, ...write } = dto;
    await this.access.assertActiveRelease(projectId, releaseId);
    return this.writer.writeVariable(projectId, {
      ...write,
      consumer: 'runtime',
    });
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
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ReadVariableDto,
  ) {
    await this.access.assertPublished(projectId);
    const tagId = await this.writer.variableId(projectId, dto.name);
    const response = await this.values.read(projectId, {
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
