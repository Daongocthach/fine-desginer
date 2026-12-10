import { ModbusWriteDto } from './dto/modbus-write.dto';
import { HttpApiPreviewDto } from './dto/http-api-preview.dto';
import { CallHttpApiDto } from './dto/call-http-api.dto';
import { FetchHttpApiDto } from './dto/fetch-http-api.dto';
import { SendHttpApiDto } from './dto/send-http-api.dto';
import { HttpApiClient } from './http-api/http-api.client';
import { callSavedHttpApi } from './http-api/http-api-call';
import { HttpApiAuthService } from './http-api/http-api-auth.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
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
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { DatasourceDiagnosticsService } from './datasource-diagnostics.service';
import { DatasourcesService } from './datasources.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { BrowseOpcUaDto } from './dto/browse-opc-ua.dto';
import { ModbusReadDto } from './dto/modbus-read.dto';
import { ReadOpcUaNodesDto } from './dto/read-opc-ua-nodes.dto';
import { TestConnectionDto } from './dto/test-connection.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';

/**
 * Communication connections of one project. The project always comes from the
 * route; a connection of another project answers 404.
 */
@ApiTags('Datasources')
@ApiBearerAuth()
@Controller('projects/:projectId/datasources')
export class DatasourcesController {
  constructor(
    private readonly service: DatasourcesService,
    private readonly diagnostics: DatasourceDiagnosticsService,
    private readonly http: HttpApiClient,
    private readonly auth: HttpApiAuthService,
  ) {}

  @Post('http-api/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview HTTP API JSON as a table' })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  preview(
    @Param('projectId', ParseUUIDPipe) _projectId: string,
    @Body() dto: HttpApiPreviewDto,
  ) {
    return this.http.execute({ ...dto });
  }

  @Post('http-api/call')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Call a saved HTTP API datasource by name' })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  call(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CallHttpApiDto,
  ) {
    return callSavedHttpApi(() =>
      this.auth.callFunction(projectId, dto.name, dto.vars ?? {}, 'designer'),
    );
  }

  @Post('http-api/fetch')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Proxy an ad-hoc HTTP request from a script' })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  fetch(
    @Param('projectId', ParseUUIDPipe) _projectId: string,
    @Body() dto: FetchHttpApiDto,
  ) {
    return this.http.sendDirect(dto);
  }

  @Post('http-api/send')
  @HttpCode(HttpStatus.OK)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Send an HTTP API request as edited, without saving it',
  })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  send(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: SendHttpApiDto,
  ) {
    const { vars, ...config } = dto;
    return this.auth.sendConfig(
      projectId,
      { ...config },
      vars ?? {},
      'designer',
    );
  }

  @Get()
  @ApiOperation({ summary: 'Connections of the project' })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  findAll(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.findAll(projectId);
  }

  @Get('diagnostics')
  @ApiOperation({
    summary: 'Health of every connection of the project',
    description:
      'What the server already knows (reading, last error, pooled connection, queue); no device is contacted.',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  diagnosticsOf(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.diagnostics.project(projectId);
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
  @ApiOperation({
    summary: 'Test a connection',
    description:
      'MODBUS_TCP and MODBUS_RTU: checks the connection, then reads `tagId`, the `probe` range or the first tag of the connection (`status` READ_OK, TCP_OK or an error code). Other protocols ignore the body. Needs EDIT, as for changing the connection.',
  })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @Permissions('designer.access')
  testConnection(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestConnectionDto,
  ) {
    return this.service.testConnection(projectId, id, dto ?? {});
  }

  @Post(':id/modbus/write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Write a Modbus value directly without creating a tag',
  })
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @Permissions('designer.access')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  modbusWrite(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModbusWriteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.modbusWrite(projectId, id, dto, user.id);
  }

  // Reads only; POST because the request carries a decoding description.
  @Post(':id/modbus/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Read Modbus registers or bits of a Modbus connection',
    description:
      'Reads `quantity` registers/bits from the zero-based `offset`, or one value decoded as `dataType`. PLC errors are reported in `status` (200); invalid requests answer 400.',
  })
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @Permissions('designer.access')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  modbusRead(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModbusReadDto,
  ) {
    return this.service.modbusRead(projectId, id, dto);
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
      search: query.search,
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
