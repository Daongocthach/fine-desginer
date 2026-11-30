import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateProjectDto } from './dto/create-project.dto';
import {
  ProjectTagPageQueryDto,
  ProjectTagSearchQueryDto,
} from './dto/project-tag-list.dto';
import {
  UpdateProjectDto,
  UpdateWidgetStylesDto,
} from './dto/update-project.dto';
import {
  ProjectRuntimePortResponseDto,
  UpdateProjectRuntimePortDto,
} from './dto/update-runtime-port.dto';
import { ProjectArchiveService } from './project-archive.service';
import { ProjectsService } from './projects.service';
import { RuntimePortService } from './runtime-port.service';
import { PublishProjectDto } from '../hmi/dto/hmi.dto';
import { ReleasesService } from '../hmi/releases.service';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly service: ProjectsService,
    private readonly releases: ReleasesService,
    private readonly runtimePorts: RuntimePortService,
    private readonly archives: ProjectArchiveService,
  ) {}
  @Get() findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }
  @Post()
  @Permissions('projects.create')
  create(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'project') findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.findOne(id, user);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.ADMIN, 'project') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }
  /** Named widget styles are design work: editors manage them, not only admins. */
  @Put(':id/widget-styles')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  updateWidgetStyles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWidgetStylesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateWidgetStyles(id, dto.styles, user);
  }
  /**
   * Creates an immutable release of all screen documents and queues its
   * Runtime build. `release.status` is QUEUED; the release becomes active when
   * its build is READY (poll GET /projects/:id/releases/:releaseId).
   */
  @Post(':id/publish')
  @HttpCode(202)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  async publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishProjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releases.publish(id, user, dto);
    try {
      await this.runtimePorts.allocate(id);
    } catch {
      // Port exhaustion or allocation failure must not prevent publishing
    }
    return { ...(await this.service.findOne(id, user)), release };
  }
  @Get(':id/runtime-port')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  getRuntimePort(@Param('id', ParseUUIDPipe) id: string): Promise<ProjectRuntimePortResponseDto> {
    return this.runtimePorts.get(id);
  }
  @Put(':id/runtime-port')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  setRuntimePort(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectRuntimePortDto,
  ): Promise<ProjectRuntimePortResponseDto> {
    return this.runtimePorts.set(id, dto.port);
  }
  /** The release runtime serves (activated release, or the latest). */
  @Get(':id/publication')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  activePublication(@Param('id', ParseUUIDPipe) id: string) {
    return this.releases.active(id);
  }
  @Post(':id/thumbnail')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: { image: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  updateThumbnail(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateThumbnail(id, image, user);
  }
  /** Uploads a runtime favicon (saved on the project by PATCH runtimeFaviconUrl). */
  @Post(':id/favicon')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: { image: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  uploadFavicon(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: Express.Multer.File | undefined,
  ) {
    return this.service.uploadFavicon(id, image);
  }
  /** Files the project under the Archive tab of the list; it keeps running and publishing as before. */
  @Post(':id/archive')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  async archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.archives.archive(id, user);
    return this.service.findOne(id, user);
  }
  @Post(':id/restore')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  async restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.archives.restore(id, user);
    return this.service.findOne(id, user);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.ADMIN, 'project') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
  @Get(':id/tags') @ProjectAccess(ProjectPermission.VIEW, 'project') tags(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.tags(id);
  }
  /** Tag counts per connection, optionally filtered by `q`. */
  @Get(':id/tags/summary')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  tagSummary(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ProjectTagSearchQueryDto,
  ) {
    return this.service.tagSummary(id, query);
  }
  /** A page of tags (list columns only), ordered by name. */
  @Get(':id/tags/page')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  tagPage(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ProjectTagPageQueryDto,
  ) {
    return this.service.tagPage(id, query);
  }
  @Get(':id/screens') @ProjectAccess(ProjectPermission.VIEW, 'project') screens(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.screens(id);
  }
}
