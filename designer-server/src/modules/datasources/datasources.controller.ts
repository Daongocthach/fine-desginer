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
import { DatasourcesService } from './datasources.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { BrowseOpcUaDto } from './dto/browse-opc-ua.dto';
import { ReadOpcUaNodesDto } from './dto/read-opc-ua-nodes.dto';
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
    description:
      'Direct children are paged (cursor/limit, `nextCursor` in the response); recursive browsing returns at most 500 nodes.',
  })
  @Permissions('designer.access')
  browse(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BrowseOpcUaDto,
  ) {
    return this.service.browse(id, query.nodeId, query.recursive, {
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
  @Permissions('designer.access')
  read(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReadOpcUaNodesDto) {
    return this.service.readNodes(id, dto.nodeIds);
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
    description:
      'Returns 409 while a project using it is RUNNING, and for published projects unless force=true.',
  })
  @ApiQuery({ name: 'force', required: false, type: Boolean })
  @Permissions('connections.manage')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('force', new ParseBoolPipe({ optional: true })) force?: boolean,
  ) {
    return this.service.remove(id, force ?? false);
  }
}
