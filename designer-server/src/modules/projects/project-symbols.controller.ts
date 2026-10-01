import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateProjectSymbolDto,
  UpdateProjectSymbolDto,
} from './dto/project-symbol.dto';
import { ProjectSymbolsService } from './project-symbols.service';

@ApiTags('Project symbols')
@ApiBearerAuth()
@Controller('projects/:projectId/symbols')
export class ProjectSymbolsController {
  constructor(private readonly service: ProjectSymbolsService) {}

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Reusable designer components of a project' })
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.list(projectId);
  }

  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateProjectSymbolDto,
  ) {
    return this.service.create(projectId, dto);
  }

  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectSymbolDto,
  ) {
    return this.service.update(projectId, id, dto);
  }

  @Delete(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(projectId, id);
  }
}
