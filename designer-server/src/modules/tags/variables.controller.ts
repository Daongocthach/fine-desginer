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
import { CreateVariableDto, UpdateVariableDto } from './dto/variable.dto';
import { VariablesService } from './variables.service';

@ApiTags('Variables')
@ApiBearerAuth()
@Controller('projects/:projectId/variables')
export class VariablesController {
  constructor(private readonly service: VariablesService) {}

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Internal variables of a project' })
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.list(projectId);
  }

  @Post()
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Create an internal variable (name + data type, value null)',
  })
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateVariableDto,
  ) {
    return this.service.create(projectId, dto);
  }

  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @ApiOperation({
    summary: 'Rename a variable or change its type (resets the value)',
  })
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVariableDto,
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
