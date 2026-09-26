import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}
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
  @Post(':id/publish')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.publish(id, user);
  }
  @Post(':id/unpublish')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  unpublish(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.unpublish(id, user);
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
  @Delete(':id') @ProjectAccess(ProjectPermission.ADMIN, 'project') remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
  @Get(':id/gateways')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  gateways(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.gateways(id);
  }
  @Get(':id/datasources')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  datasources(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.datasources(id);
  }
  @Post(':id/datasources/:datasourceId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  attachDatasource(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('datasourceId', ParseUUIDPipe) datasourceId: string,
  ) {
    return this.service.attachDatasource(id, datasourceId);
  }
  @Delete(':id/datasources/:datasourceId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  detachDatasource(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('datasourceId', ParseUUIDPipe) datasourceId: string,
  ) {
    return this.service.detachDatasource(id, datasourceId);
  }
  @Get(':id/tags') @ProjectAccess(ProjectPermission.VIEW, 'project') tags(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.tags(id);
  }
  @Get(':id/screens') @ProjectAccess(ProjectPermission.VIEW, 'project') screens(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.screens(id);
  }
}
