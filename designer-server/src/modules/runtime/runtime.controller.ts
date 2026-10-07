import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeTagListQueryDto } from './dto/runtime-tag-list.dto';
import { RuntimeAccessService } from './runtime-access.service';
import {
  CurrentRuntimeViewer,
  RuntimeViewerGuard,
} from './runtime-viewer.guard';
import type { RuntimeViewer } from './runtime-viewer.interface';

/**
 * Data of a published project for the runtime page. Accepts a runtime token,
 * a designer token with project access, or none (PUBLIC projects).
 */
@ApiTags('Runtime')
@ApiBearerAuth()
@Public()
@UseGuards(RuntimeViewerGuard)
@Controller('runtime/:projectId')
export class RuntimeController {
  constructor(
    private readonly access: RuntimeAccessService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('publication')
  @ApiOperation({
    summary:
      "Active release, without the widgets the viewer's role may not see",
  })
  @ApiQuery({
    name: 'releaseId',
    required: false,
    description:
      'Release the Runtime build belongs to; 409 RELEASE_OUTDATED when another release is active',
  })
  publication(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Query('releaseId', new ParseUUIDPipe({ optional: true }))
    releaseId?: string,
  ) {
    return this.access.publication(viewer, releaseId);
  }

  @Get('tags/page')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'One page of the tags a tag list table (TAG_TABLE, rowSource "tags") of the active release shows',
  })
  tagPage(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Query() query: RuntimeTagListQueryDto,
  ) {
    return this.access.tagListPage(viewer, query);
  }

  @Get('data-tables/:widgetId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Rows of a DATA_TABLE widget of the active release (query and connection come from the release)',
  })
  dataTable(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Param('widgetId', ParseUUIDPipe) widgetId: string,
  ) {
    return this.access.dataTable(viewer, widgetId);
  }

  @Get('state')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Running state of the project (polled by the runtime page)',
  })
  async state(@CurrentRuntimeViewer() viewer: RuntimeViewer) {
    const project = await this.prisma.project.findUnique({
      where: { id: viewer.projectId },
      select: {
        id: true,
        name: true,
        status: true,
        publishedAt: true,
        activePublicationId: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }
}
