import { Controller, Delete, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  errorLogStore,
  type ErrorLogLevel,
  type SystemErrorLogEntry,
} from '../../common/logging/error-log.store';
import {
  SystemUpdateService,
  type SystemUpdateReport,
} from './system-update.service';

@ApiTags('System')
@ApiBearerAuth()
@Controller('system')
export class SystemUpdateController {
  constructor(private readonly systemUpdate: SystemUpdateService) {}

  @Get('update')
  @ApiOkResponse({
    description:
      'Kiểm tra phiên bản mới từ manifest nội bộ (UPDATE_MANIFEST_URL)',
  })
  checkUpdate(): Promise<SystemUpdateReport> {
    return this.systemUpdate.checkForUpdates();
  }

  @Get('error-logs')
  @ApiOkResponse({
    description: 'Danh sách log lỗi và cảnh báo gần đây của hệ thống',
  })
  getErrorLogs(
    @Query('level') level?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ): { items: SystemErrorLogEntry[]; total: number } {
    const normalized: 'all' | ErrorLogLevel =
      level === 'error' || level === 'warn' ? level : 'all';
    const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
    return errorLogStore.list({
      level: normalized,
      search,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Delete('error-logs')
  @ApiOkResponse({ description: 'Xóa danh sách log lỗi trong bộ nhớ tạm' })
  clearErrorLogs(): { cleared: number } {
    return errorLogStore.clear();
  }
}
