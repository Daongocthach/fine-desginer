import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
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
import { AssetsService } from './assets.service';
import { ComponentLibraryService } from './component-library.service';
import { DocumentsService } from './documents.service';
import { ModelAssetsService } from './model-assets.service';
import {
  MODEL_UPLOAD_CHUNK_SIZE,
  ModelUploadsService,
} from './model-uploads.service';
import {
  ArchiveComponentDto,
  AssetQueryDto,
  CreateComponentDto,
  DetectModelJointsDto,
  ListComponentsQueryDto,
  PageQueryDto,
  PublishComponentDto,
  ResolveComponentsDto,
  SaveComponentDraftDto,
  SaveScreenDocumentDto,
  StartModelUploadDto,
  UploadModelDto,
  ValidateComponentDto,
} from './dto/hmi.dto';
import { ReleasesService } from './releases.service';
import { TagSearchService } from './tag-search.service';

@ApiTags('HMI documents')
@ApiBearerAuth()
@Controller('screens')
export class ScreenDocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /** Draft document; converted in memory from legacy widgets when never saved. */
  @Get(':id/document')
  @ProjectAccess(ProjectPermission.VIEW, 'screen')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const loaded = await this.documents.load(id);
    return {
      document: loaded.document,
      revision: loaded.revision,
      converted: loaded.converted,
      conversionReport: loaded.conversionReport,
    };
  }

  @Put(':id/document')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  save(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveScreenDocumentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.documents.save(id, dto.baseRevision, dto.document, user.id);
  }
}

@ApiTags('HMI component library')
@ApiBearerAuth()
@Controller('projects/:projectId')
export class ProjectLibraryController {
  constructor(
    private readonly components: ComponentLibraryService,
    private readonly assets: AssetsService,
    private readonly modelAssets: ModelAssetsService,
    private readonly modelUploads: ModelUploadsService,
    private readonly releases: ReleasesService,
    private readonly tags: TagSearchService,
  ) {}

  @Get('components')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  list(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ListComponentsQueryDto,
  ) {
    return this.components.list(projectId, query);
  }

  @Post('components/resolve')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  async resolve(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ResolveComponentsDto,
  ) {
    return this.components.resolve(projectId, dto.refs);
  }

  @Post('components/validate')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  async validate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ValidateComponentDto,
  ) {
    const refs =
      dto.source?.kind === 'composite'
        ? Object.values(dto.source.nodes ?? {})
            .map((node) => node.component)
            .filter((ref): ref is NonNullable<typeof ref> => Boolean(ref))
        : [];
    const { records } = await this.components.resolve(projectId, refs);
    return this.components.validateSource(projectId, dto.source, records);
  }

  @Get('components/:componentId')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  get(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('componentId') componentId: string,
  ) {
    return this.components.get(projectId, componentId);
  }

  @Get('components/:componentId/usage')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  usage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
  ) {
    return this.components.usage(projectId, componentId);
  }

  @Post('components')
  @Permissions('components.manage')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateComponentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.components.create(projectId, dto, user);
  }

  @Put('components/:componentId/draft')
  @Permissions('components.manage')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  saveDraft(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('componentId') componentId: string,
    @Body() dto: SaveComponentDraftDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.components.saveDraft(projectId, componentId, dto, user);
  }

  @Post('components/:componentId/publish')
  @HttpCode(200)
  @Permissions('components.publish')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  publish(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
    @Body() dto: PublishComponentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.components.publish(projectId, componentId, dto.version, user);
  }

  @Post('components/:componentId/archive')
  @HttpCode(200)
  @Permissions('components.manage')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  archive(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
    @Body() dto: ArchiveComponentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.components.setArchived(
      projectId,
      componentId,
      dto.archived,
      user,
    );
  }

  @Get('assets')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  listAssets(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: AssetQueryDto,
  ) {
    return this.assets.search(projectId, query);
  }

  @Post('assets')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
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
  uploadAsset(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @UploadedFile() image: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assets.upload(projectId, image, user.id);
  }

  /** 3D model (GLB, STL, OBJ as is; STEP/IGES/BREP converted to GLB). Answers once the conversion is done. */
  @Post('assets/models')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['model'],
      properties: {
        model: { type: 'string', format: 'binary' },
        quality: { type: 'string', enum: ['low', 'medium', 'high'] },
      },
    },
  })
  // Larger files use the chunked upload below (the client switches at the same size).
  @UseInterceptors(
    FileInterceptor('model', {
      storage: memoryStorage(),
      limits: { fileSize: MODEL_UPLOAD_CHUNK_SIZE, files: 1 },
    }),
  )
  uploadModel(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @UploadedFile() model: Express.Multer.File | undefined,
    @Body() dto: UploadModelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.modelAssets.upload(
      projectId,
      model,
      dto.quality ?? 'medium',
      user.id,
    );
  }

  /** Joints (parent, origin, axis) between parts of a GLB model, from the round faces they share. */
  @Post('assets/models/joints')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  detectModelJoints(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: DetectModelJointsDto,
  ) {
    return this.modelAssets.joints(projectId, dto.model, dto.parts, dto.base);
  }

  /** Chunked upload for models larger than one request allows (proxies such as Cloudflare cap bodies at 100 MB). */
  @Post('assets/models/uploads')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  startModelUpload(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: StartModelUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.modelUploads.start(projectId, dto.fileName, dto.size, user.id);
  }

  @Put('assets/models/uploads/:uploadId/chunks/:index')
  @HttpCode(204)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['chunk'],
      properties: { chunk: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('chunk', {
      storage: memoryStorage(),
      limits: { fileSize: MODEL_UPLOAD_CHUNK_SIZE, files: 1 },
    }),
  )
  async putModelChunk(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('uploadId', ParseUUIDPipe) uploadId: string,
    @Param('index', ParseIntPipe) index: number,
    @UploadedFile() chunk: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    await this.modelUploads.putChunk(
      projectId,
      uploadId,
      index,
      chunk?.buffer,
      user.id,
    );
  }

  /** Starts storing (and converting) the joined file; poll the upload until it is done. */
  @Post('assets/models/uploads/:uploadId/complete')
  @HttpCode(202)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  completeModelUpload(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('uploadId', ParseUUIDPipe) uploadId: string,
    @Body() dto: UploadModelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.modelUploads.complete(
      projectId,
      uploadId,
      dto.quality ?? 'medium',
      user.id,
    );
  }

  @Get('assets/models/uploads/:uploadId')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  getModelUpload(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('uploadId', ParseUUIDPipe) uploadId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.modelUploads.status(projectId, uploadId, user.id);
  }

  @Get('tags/search')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  searchTags(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: PageQueryDto,
  ) {
    return this.tags.search(projectId, query);
  }

  @Get('releases')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  listReleases(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.releases.list(projectId);
  }

  /** Release with its build status (QUEUED, BUILDING, READY, FAILED or LEGACY); polled after publishing. */
  @Get('releases/:releaseId')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  getRelease(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
  ) {
    return this.releases.get(projectId, releaseId);
  }

  /** Rollback / roll forward to a READY (or LEGACY) release. */
  @Post('releases/:releaseId/activate')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  activate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
  ) {
    return this.releases.activate(projectId, releaseId);
  }

  /** Queues the dist build of a LEGACY or FAILED release. */
  @Post('releases/:releaseId/build')
  @HttpCode(202)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  rebuild(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
  ) {
    return this.releases.rebuild(projectId, releaseId);
  }
}
