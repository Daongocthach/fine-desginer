import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import {
  CreateProjectCodeDto,
  UpdateProjectCodeDto,
} from './dto/project-code.dto';
import { UpdateProjectStartupDto } from './dto/project-startup.dto';
import { ProjectCodeService } from './project-code.service';
import { ProjectStartupService } from './project-startup.service';

@ApiTags('Project code')
@ApiBearerAuth()
@Controller('projects/:projectId/code')
export class ProjectCodeController {
  constructor(
    private readonly service: ProjectCodeService,
    private readonly startup: ProjectStartupService,
  ) {}
  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.list(projectId);
  }
  @Get('startup')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({
    summary: 'Startup function of the project and its last run on the server',
  })
  getStartup(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.startup.get(projectId);
  }
  @Put('startup')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary:
      'Set or clear the function the server runs when the project starts',
  })
  updateStartup(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectStartupDto,
  ) {
    return this.startup.update(projectId, dto);
  }
  @Post('startup/run')
  @HttpCode(HttpStatus.ACCEPTED)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary:
      'Run the startup function again (409 unless the project is running)',
  })
  runStartup(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.startup.runNow(projectId);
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
