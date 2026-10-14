import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccess } from '../../common/decorators/project-access.decorator';
import { ProjectAccessGuard } from '../../common/guards/project-access.guard';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { DatabaseConnectionsService } from './database-connections.service';
import {
  CreateDatabaseConnectionDto,
  DatabaseConnectionListQueryDto,
  DraftDatabaseConnectionTestDto,
  DraftDatabaseListDto,
  SavedDatabaseConnectionTestDto,
  SavedDatabaseListDto,
  UpdateDatabaseConnectionDto,
} from './dto/database-connection.dto';
import {
  DatabaseConnectionListResponseDto,
  DatabaseConnectionResponseDto,
  DatabaseConnectionTestResponseDto,
  DatabaseListResponseDto,
  DatabaseSchemaResponseDto,
} from './dto/database-connection-response.dto';
import {
  DatabaseQueryResponseDto,
  ExecuteDatabaseQueryDto,
} from './dto/database-query.dto';
import { DatabaseQueryService } from './query/database-query.service';

@ApiTags('Database connections')
@ApiBearerAuth()
@UseGuards(ProjectAccessGuard)
@Controller('projects/:projectId/database-connections')
export class DatabaseConnectionsController {
  constructor(
    private readonly service: DatabaseConnectionsService,
    private readonly queries: DatabaseQueryService,
  ) {}

  @Get()
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'List database connections for a project' })
  @ApiOkResponse({ type: DatabaseConnectionListResponseDto })
  list(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: DatabaseConnectionListQueryDto,
  ): Promise<DatabaseConnectionListResponseDto> {
    return this.service.list(projectId, query);
  }

  @Get(':connectionId')
  @ProjectAccess(ProjectPermission.VIEW, 'project')
  @ApiOperation({ summary: 'Get details of a database connection' })
  @ApiOkResponse({ type: DatabaseConnectionResponseDto })
  findOne(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ): Promise<DatabaseConnectionResponseDto> {
    return this.service.findOne(projectId, connectionId);
  }

  @Post()
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Create a database connection for a project' })
  @ApiCreatedResponse({ type: DatabaseConnectionResponseDto })
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateDatabaseConnectionDto,
  ): Promise<DatabaseConnectionResponseDto> {
    return this.service.create(projectId, dto);
  }

  @Patch(':connectionId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Update a database connection' })
  @ApiOkResponse({ type: DatabaseConnectionResponseDto })
  update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body() dto: UpdateDatabaseConnectionDto,
  ): Promise<DatabaseConnectionResponseDto> {
    return this.service.update(projectId, connectionId, dto);
  }

  @Delete(':connectionId')
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @ApiOperation({ summary: 'Delete a database connection' })
  @ApiOkResponse({ schema: { properties: { id: { type: 'string' } } } })
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ): Promise<{ id: string }> {
    return this.service.remove(projectId, connectionId);
  }

  @Post('test')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Test a draft database connection configuration' })
  @ApiOkResponse({ type: DatabaseConnectionTestResponseDto })
  testDraft(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: DraftDatabaseConnectionTestDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DatabaseConnectionTestResponseDto> {
    return this.service.testDraft(projectId, dto, user.id);
  }

  @Post('databases')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'List the databases of a draft server configuration',
    description:
      'Logs in with the given credentials and returns the databases the user can open. Failures are a 200 response with success false and an errorCode.',
  })
  @ApiOkResponse({ type: DatabaseListResponseDto })
  listDraftDatabases(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: DraftDatabaseListDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DatabaseListResponseDto> {
    return this.service.listDraftDatabases(projectId, dto, user.id);
  }

  @Post(':connectionId/databases')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'List databases while editing a saved connection',
    description: 'The saved password is used when password is omitted.',
  })
  @ApiOkResponse({ type: DatabaseListResponseDto })
  listSavedDatabases(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body() dto: SavedDatabaseListDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DatabaseListResponseDto> {
    return this.service.listSavedDatabases(
      projectId,
      connectionId,
      dto,
      user.id,
    );
  }

  @Post(':connectionId/test')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.ADMIN, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Test a saved database connection configuration',
    description:
      'All override connection fields are required except password. When override is omitted, saved configuration is tested and result is recorded.',
  })
  @ApiBody({
    required: false,
    examples: {
      saved: {
        summary: 'Test the saved configuration and record the result',
        value: {},
      },
      override: {
        summary: 'Test unsaved edits; result is not recorded',
        value: {
          override: {
            type: 'POSTGRESQL',
            host: '192.168.10.20',
            port: 5432,
            databaseName: 'plant_mes',
            username: 'fine_reader',
            tlsEnabled: true,
            tlsVerifyCertificate: true,
            connectTimeoutMs: 10000,
          },
        },
      },
    },
  })
  @ApiOkResponse({ type: DatabaseConnectionTestResponseDto })
  testSaved(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        expectedType: SavedDatabaseConnectionTestDto,
      }),
    )
    dto: SavedDatabaseConnectionTestDto | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<DatabaseConnectionTestResponseDto> {
    return this.service.testSaved(projectId, connectionId, dto ?? {}, user.id);
  }

  @Get(':connectionId/schema')
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'List the tables, views and columns of a saved connection',
    description:
      'Reads information_schema of the connection database with its saved credentials. Failures are a 200 response with success false and an errorCode.',
  })
  @ApiOkResponse({ type: DatabaseSchemaResponseDto })
  schema(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<DatabaseSchemaResponseDto> {
    return this.service.readSchema(projectId, connectionId, user.id);
  }

  @Post(':connectionId/query')
  @HttpCode(200)
  @ProjectAccess(ProjectPermission.EDIT, 'project')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Run a DATA_TABLE query on a saved connection (designer preview)',
    description:
      'One read-only SELECT. Runs in a read-only transaction (rolled back on SQL Server) with a timeout and a row cap; failures are a 200 response with success false and an errorCode.',
  })
  @ApiOkResponse({ type: DatabaseQueryResponseDto })
  query(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
    @Body() dto: ExecuteDatabaseQueryDto,
  ): Promise<DatabaseQueryResponseDto> {
    return this.queries.execute({
      projectId,
      connectionId,
      sql: dto.query,
      maxRows: dto.maxRows,
      includeDetail: true,
    });
  }
}
