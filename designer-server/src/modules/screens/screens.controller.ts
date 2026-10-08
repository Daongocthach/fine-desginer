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
@ApiTags('Screens')
@ApiBearerAuth()
@Controller('screens')
export class ScreensController {
  constructor(
    private readonly service: ScreensService,
    private readonly images: ScreenImagesService,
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
  /**
   * Legacy editor save (widget list). Kept until the document editor
   * replaces it; the screen document is rewritten from the result in the
   * same transaction (see ScreensService.syncDocumentFromWidgets).
   */
  @Put(':id/design')
  @ProjectAccess(ProjectPermission.EDIT, 'screen')
  @ApiConflictResponse({
    description:
      'expectedVersion is older than the stored designVersion (code DESIGN_VERSION_CONFLICT, currentVersion).',
  })
  saveDesign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveScreenDesignDto,
  ) {
    return this.service.saveDesign(id, dto, {
      expectedVersion: dto.expectedVersion,
      rejectStale: true,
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
  @Delete(':id') @ProjectAccess(ProjectPermission.EDIT, 'screen') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
