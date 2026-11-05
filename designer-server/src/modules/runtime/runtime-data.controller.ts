import {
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
  StreamableFile,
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
  RuntimeBackupDto,
  RuntimeDataInfoDto,
  RuntimeDataQueryDto,
  RuntimeDataRowsDto,
} from './dto/runtime-data.dto';
import { RuntimeDataService } from './runtime-data.service';

@ApiTags('Runtime data')
@ApiBearerAuth()
@ProjectAccess(ProjectPermission.ADMIN, 'project')
@Controller('projects/:projectId/runtime-data')
export class RuntimeDataController {
  constructor(private readonly service: RuntimeDataService) {}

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

  @Get('tables/:table')
  @ApiOperation({
    summary:
      'Read all columns of an existing SQLite table (read-only, paginated)',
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
