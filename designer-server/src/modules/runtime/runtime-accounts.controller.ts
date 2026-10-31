import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { UpdateRuntimeAccountDto } from './dto/runtime-accounts.dto';
import { RuntimeAccountsService } from './runtime-accounts.service';
import {
  CurrentRuntimeViewer,
  RuntimeViewerGuard,
} from './runtime-viewer.guard';
import type { RuntimeViewer } from './runtime-viewer.interface';

/** Account management inside the runtime (roles with users.view / users.manage). */
@ApiTags('Runtime')
@ApiBearerAuth()
@Public()
@UseGuards(RuntimeViewerGuard)
@Controller('runtime/:projectId/accounts')
export class RuntimeAccountsController {
  constructor(private readonly service: RuntimeAccountsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Runtime accounts of the project and the roles of the active release',
  })
  list(@CurrentRuntimeViewer() viewer: RuntimeViewer) {
    return this.service.list(viewer);
  }

  @Patch(':userId')
  @ApiOperation({
    summary:
      'Approve, lock, change the role of or reset the password of an account',
  })
  update(
    @CurrentRuntimeViewer() viewer: RuntimeViewer,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateRuntimeAccountDto,
  ) {
    return this.service.update(viewer, userId, dto);
  }
}
