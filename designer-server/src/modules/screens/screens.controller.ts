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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiBody, ApiConflictResponse, ApiConsumes } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateScreenDto } from './dto/create-screen.dto';
import { SaveScreenDesignDto } from './dto/save-screen-design.dto';
import { UpdateScreenDto } from './dto/update-screen.dto';
import { ScreensService } from './screens.service';
import { ScreenImagesService } from './screen-images.service';
import { MAX_VIDEO_SIZE, ScreenVideosService } from './screen-videos.service';
@ApiTags('Screens')
@ApiBearerAuth()
@Controller('screens')
export class ScreensController {
  constructor(
    private readonly service: ScreensService,
    private readonly images: ScreenImagesService,
    private readonly videos: ScreenVideosService,
  ) {}
  @Get()
  @ApiQuery({ name: 'projectId', required: false, type: String })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(user, projectId);
  }
  @Post() @ProjectAccess(ProjectPermission.EDIT, 'screen') create(
    @Body() dto: CreateScreenDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id') @ProjectAccess(ProjectPermission.VIEW, 'screen') findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(id);
  }
  @Patch(':id') @ProjectAccess(ProjectPermission.EDIT, 'screen') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateScreenDto,
  ) {
    return this.service.update(id, dto);
  }
  /** Widget-list input adapter; persists ScreenDocument and derives read projections. */
  @Put(':id/design')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @ApiConflictResponse({
    description:
      'expectedVersion is older than the stored designVersion (code DESIGN_VERSION_CONFLICT, currentVersion).',
  })
  saveDesign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveScreenDesignDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.saveDesign(id, dto, {
      expectedVersion: dto.expectedVersion,
      rejectStale: true,
      userId: user.id,
    });
  }
  @Post(':id/assets/images')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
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
  uploadImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: Express.Multer.File | undefined,
  ) {
    return this.images.save(id, image?.buffer);
  }
  /** Video of a VIDEO widget (MP4 or WebM, kept as uploaded). */
  @Post(':id/assets/videos')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['video'],
      properties: { video: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('video', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_VIDEO_SIZE, files: 1 },
    }),
  )
  uploadVideo(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() video: Express.Multer.File | undefined,
  ) {
    return this.videos.save(id, video?.buffer);
  }
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'screen') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
