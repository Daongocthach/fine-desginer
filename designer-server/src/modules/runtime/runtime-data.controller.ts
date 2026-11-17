import { RuntimeLoginService } from './runtime-login.service';
import { RuntimeLoginRequestDto } from './dto/runtime-login.dto';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { RuntimeSqlService } from './runtime-sql.service';
import {
  RuntimeSchemaDto,
  RuntimeSqlRequestDto,
  RuntimeSqlResponseDto,
} from './dto/runtime-sql.dto';
import { RuntimeDataEditService } from './runtime-data-edit.service';
import {
  Body,
  Patch,
  ParseIntPipe,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import {
  RuntimeAddColumnDto,
  RuntimeCreateTableDto,
  RuntimeRowValuesDto,
  RuntimeRowResultDto,
  RuntimeTableInfoDto,
  RuntimeBackupDto,
  RuntimeDataInfoDto,
  RuntimeDataQueryDto,
  RuntimeDataRowsDto,
} from './dto/runtime-data.dto';
import { RuntimeDataService } from './runtime-data.service';
import { RuntimeDbQueryService } from './runtime-db-query.service';
import { ExecuteDatabaseQueryDto } from '../database-connections/dto/database-query.dto';

@ApiTags('Runtime data')
@ApiBearerAuth()
@ProjectAccess(ProjectPermission.ADMIN, 'project')
@Controller('projects/:projectId/runtime-data')
export class RuntimeDataController {
  constructor(
    private readonly service: RuntimeDataService,
    private readonly editor: RuntimeDataEditService,
    private readonly sqlTool: RuntimeSqlService,
    private readonly loginService: RuntimeLoginService,
    private readonly runtimeDb: RuntimeDbQueryService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Preview runtime login against project runtime.db (requires project VIEW permission)',
  })
  previewLogin(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeLoginRequestDto,
    @CurrentUser() user: AuthUser,
    @Req() req: { ip?: string },
  ) {
    return this.loginService.previewLogin(projectId, dto, user, req.ip);
  }

  @Get('schema')
  @ApiOperation({
    summary: 'Runtime table and column schema (does not create a database)',
  })
  @ApiOkResponse({ type: RuntimeSchemaDto })
  schema(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.sqlTool.schema(projectId);
  }

  /** Designer preview of a DATA_TABLE or REPEATER on the runtime database (the same rows the runtime shows). */
  @Post('db-query')
  @HttpCode(HttpStatus.OK)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Run a read-only SELECT on the project runtime database (designer preview)',
  })
  dbQuery(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ExecuteDatabaseQueryDto,
  ) {
    return this.runtimeDb.query(projectId, dto.query, dto.maxRows ?? 1000);
  }

  @Post('sql')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Execute an atomic SQL batch in the project runtime database',
  })
  @ApiOkResponse({ type: RuntimeSqlResponseDto })
  executeSql(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeSqlRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sqlTool.execute(projectId, dto, user);
  }

  @Get()
  @ApiOperation({
    summary: 'Runtime SQLite database information (does not create a database)',
  })
  @ApiOkResponse({ type: RuntimeDataInfoDto })
  info(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.service.info(projectId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({
    summary: 'Delete the runtime SQLite database (backups are kept)',
  })
  deleteDatabase(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteDatabase(projectId, user);
  }

  @Post('backups')
  @ApiOperation({
    summary: 'Create a consistent SQLite backup, retaining the newest ten',
  })
  @ApiCreatedResponse({ type: RuntimeBackupDto })
  createBackup(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createBackup(projectId, user);
  }

  @Get('backups/:fileName')
  @ApiProduces('application/vnd.sqlite3')
  @ApiOperation({ summary: 'Download a runtime SQLite backup' })
  @Header('Cache-Control', 'no-store')
  async download(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('fileName') fileName: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.service.download(projectId, fileName, user);
    return new StreamableFile(data, {
      type: 'application/vnd.sqlite3',
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  @Delete('backups/:fileName')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete a runtime database backup' })
  deleteBackup(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('fileName') fileName: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.deleteBackup(projectId, fileName, user);
  }

  @Post('tables')
  @ApiOperation({ summary: 'Create a runtime table' })
  @ApiCreatedResponse({ type: RuntimeTableInfoDto })
  createTable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeCreateTableDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.createTable(projectId, dto, user);
  }

  @Delete('tables/:table')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Drop a runtime table' })
  dropTable(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.dropTable(projectId, table, user);
  }

  @Post('tables/:table/columns')
  @ApiOperation({ summary: 'Add a column to a runtime table' })
  @ApiCreatedResponse({ description: 'Column added' })
  addColumn(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @Body() dto: RuntimeAddColumnDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.addColumn(projectId, table, dto, user);
  }

  @Post('tables/:table/rows')
  @ApiOperation({ summary: 'Insert a runtime row' })
  @ApiCreatedResponse({ type: RuntimeRowResultDto })
  insertRow(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @Body() dto: RuntimeRowValuesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.insertRow(projectId, table, dto, user);
  }

  @Patch('tables/:table/rows/:rowId')
  @ApiOperation({ summary: 'Update a runtime row by rowid' })
  @ApiOkResponse({ type: RuntimeRowResultDto })
  updateRow(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @Param('rowId', ParseIntPipe) rowId: number,
    @Body() dto: RuntimeRowValuesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.updateRow(projectId, table, rowId, dto, user);
  }

  @Delete('tables/:table/rows/:rowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete a runtime row by rowid' })
  deleteRow(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @Param('rowId', ParseIntPipe) rowId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.editor.deleteRow(projectId, table, rowId, user);
  }

  @Get('tables/:table')
  @ApiOperation({
    summary:
      'Read non-secret columns, schema and rowids of an existing SQLite table',
  })
  @ApiOkResponse({ type: RuntimeDataRowsDto })
  rows(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('table') table: string,
    @Query() query: RuntimeDataQueryDto,
  ) {
    return this.service.rows(projectId, table, query);
  }
}
