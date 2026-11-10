import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { PrismaService } from '../../database/prisma.service';
import { CallHttpApiDto } from '../datasources/dto/call-http-api.dto';
import { HttpApiClient } from '../datasources/http-api/http-api.client';
import { RuntimeLoginRequestDto } from './dto/runtime-login.dto';
import { RuntimeTagListQueryDto } from './dto/runtime-tag-list.dto';
import { RuntimeLoginService } from './runtime-login.service';
import { RuntimePublicationService } from './runtime-publication.service';

/** Anonymous access to the entire published project. */
@ApiTags('Runtime')
@Public()
@Controller('runtime/:projectId')
export class RuntimeController {
  constructor(
    private readonly access: RuntimePublicationService,
    private readonly prisma: PrismaService,
    private readonly loginService: RuntimeLoginService,
    private readonly http: HttpApiClient,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Verify runtime credentials against project runtime.db',
  })
  login(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeLoginRequestDto,
    @Req() req: { ip?: string },
  ) {
    return this.loginService.login(projectId, dto, req.ip);
  }

  @Get('publication')
  @ApiOperation({
    summary: 'Active release, including every screen and widget',
  })
  @ApiQuery({
    name: 'releaseId',
    required: false,
    description:
      'Release the Runtime build belongs to; 409 RELEASE_OUTDATED when another release is active',
  })
  publication(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query('releaseId', new ParseUUIDPipe({ optional: true }))
    releaseId?: string,
  ) {
    return this.access.publication(projectId, releaseId);
  }

  @Get('tags/page')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'One page of the tags a tag list table (TAG_TABLE, rowSource "tags") of the active release shows',
  })
  tagPage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: RuntimeTagListQueryDto,
  ) {
    return this.access.tagListPage(projectId, query);
  }

  @Get('data-tables/:widgetId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Rows of a DATA_TABLE widget of the active release (query and connection come from the release)',
  })
  dataTable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('widgetId', ParseUUIDPipe) widgetId: string,
  ) {
    return this.access.dataTable(projectId, widgetId);
  }

  @Get('state')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Running state of the project (polled by the runtime page)',
  })
  async state(@Param('projectId', ParseUUIDPipe) projectId: string) {
    await this.access.assertPublished(projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        status: true,
        publishedAt: true,
        activePublicationId: true,
        runtimePort: true,
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  @Post('http-api/call')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Call a saved HTTP API datasource of the published project',
  })
  async callHttpApi(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CallHttpApiDto,
  ) {
    await this.access.assertPublished(projectId);
    const datasource = await this.prisma.datasource.findFirst({
      where: { projectId, type: 'HTTP_API', name: dto.name },
    });
    if (!datasource) {
      throw new NotFoundException(`HTTP API "${dto.name}" not found`);
    }
    const result = await this.http.fetchJson(
      (datasource.config as Record<string, unknown>) ?? {},
    );
    if (!result.success) return { success: false, message: result.message };
    return { success: true, data: result.json };
  }
}
