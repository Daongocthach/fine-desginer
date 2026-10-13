import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateProjectCodeDto,
  UpdateProjectCodeDto,
} from './dto/project-code.dto';
import { ProjectCodeService } from './project-code.service';

@ApiTags('Project code')
@ApiBearerAuth()
@Controller('projects/:projectId/code')
export class ProjectCodeController {
  constructor(private readonly service: ProjectCodeService) {}
  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.list(projectId);
  }
  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateProjectCodeDto,
  ) {
    return this.service.create(projectId, dto);
  }
  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectCodeDto,
  ) {
    return this.service.update(projectId, id, dto);
  }
  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiQuery({
    name: 'force',
    required: false,
    description: 'Delete even when the code is used (409 otherwise)',
  })
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('force') force?: string,
  ) {
    return this.service.remove(projectId, id, force === 'true');
  }
}
