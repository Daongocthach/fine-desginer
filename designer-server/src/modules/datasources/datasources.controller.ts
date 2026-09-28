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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { DatasourcesService } from './datasources.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { BrowseOpcUaDto } from './dto/browse-opc-ua.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';

/** Global connections, shared by every project. */
@ApiTags('Datasources')
@ApiBearerAuth()
@Controller('datasources')
export class DatasourcesController {
  constructor(private readonly service: DatasourcesService) {}
  @Get() findAll() {
    return this.service.findAll();
  }
  @Post() @Permissions('connections.manage') create(
    @Body() dto: CreateDatasourceDto,
  ) {
    return this.service.create(dto);
  }
  @Get(':id/usage')
  @ApiOperation({
    summary:
      'Projects, tags and bindings removed when the connection is deleted',
  })
  @Permissions('connections.manage')
  usage(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.usage(id);
  }
  @Post(':id/test-connection')
  @Permissions('designer.access')
  testConnection(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.testConnection(id);
  }
  @Get(':id/browse')
  @ApiOperation({
    summary: 'Browse direct children or all descendants of an OPC UA node',
  })
  @Permissions('designer.access')
  browse(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BrowseOpcUaDto,
  ) {
    return this.service.browse(id, query.nodeId, query.recursive);
  }
  @Get(':id') findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }
  @Patch(':id') @Permissions('connections.manage') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDatasourceDto,
  ) {
    return this.service.update(id, dto);
  }
  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a connection with every tag and binding created from it',
  })
  @Permissions('connections.manage')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}

/** Project-scoped values: only the project's own tags on a connection. */
@ApiTags('Datasources')
@ApiBearerAuth()
@Controller('projects/:projectId/datasources')
export class ProjectDatasourcesController {
  constructor(private readonly service: DatasourcesService) {}
  @Get(':datasourceId/snapshot')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  snapshot(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('datasourceId', ParseUUIDPipe) datasourceId: string,
    @Query('consumer') consumer?: string,
  ) {
    return this.service.snapshot(datasourceId, projectId, consumer);
  }
}
