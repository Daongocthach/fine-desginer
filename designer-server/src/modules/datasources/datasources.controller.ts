import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  ParseBoolPipe,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { DatasourcesService } from './datasources.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { BrowseOpcUaDto } from './dto/browse-opc-ua.dto';
import { ReadOpcUaNodesDto } from './dto/read-opc-ua-nodes.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';

/**
 * Communication connections of one project. The project always comes from the
 * route; a connection of another project answers 404.
 */
@ApiTags('Datasources')
@ApiBearerAuth()
@Controller('projects/:projectId/datasources')
export class DatasourcesController {
  constructor(private readonly service: DatasourcesService) {}

  @Get()
  @ApiOperation({ summary: 'Connections of the project' })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  findAll(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.findAll(projectId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a connection in the project' })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateDatasourceDto,
  ) {
    return this.service.create(projectId, dto);
  }

  @Get(':id/usage')
  @ApiOperation({
    summary: 'Tags and bindings removed when the connection is deleted',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  usage(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.usage(projectId, id);
  }

  @Post(':id/test-connection')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @Permissions('designer.access')
  testConnection(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.testConnection(projectId, id);
  }

  @Get(':id/browse')
  @ApiOperation({
    summary: 'Browse direct children or all descendants of an OPC UA node',
    description:
      'Direct children are paged (cursor/limit, `nextCursor` in the response); recursive browsing returns at most 500 nodes.',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @Permissions('designer.access')
  browse(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BrowseOpcUaDto,
  ) {
    return this.service.browse(projectId, id, query.nodeId, query.recursive, {
      offset: query.cursor,
      limit: query.limit,
      fresherThan: query.fresherThan,
    });
  }

  // POST because up to 1000 NodeIds do not fit in a URL; it only reads.
  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Read current values of OPC UA nodes (browser preview, no tags)',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @Permissions('designer.access')
  read(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReadOpcUaNodesDto,
  ) {
    return this.service.readNodes(projectId, id, dto.nodeIds);
  }

  @Get(':id')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  findOne(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(projectId, id);
  }

  @Patch(':id')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDatasourceDto,
  ) {
    return this.service.update(projectId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a connection with every tag and binding created from it',
    description:
      'Returns 409 while the project is RUNNING, and for a published project unless force=true.',
  })
  @ApiQuery({ name: 'force', required: false, type: Boolean })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('force', new ParseBoolPipe({ optional: true })) force?: boolean,
  ) {
    return this.service.remove(projectId, id, force ?? false);
  }
}
