import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
}
