import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { RuntimeProjectThrottlerGuard } from '../../common/guards/runtime-project-throttler.guard';
import { RuntimePublicationService } from '../runtime/runtime-publication.service';
import { CallHttpApiDto } from './dto/call-http-api.dto';
import { FetchHttpApiDto } from './dto/fetch-http-api.dto';
import { callSavedHttpApi } from './http-api/http-api-call';
import { HttpApiAuthService } from './http-api/http-api-auth.service';
import { HttpApiClient } from './http-api/http-api.client';

/**
 * Saved HTTP API calls of the published project. Lives with the datasources
 * because the auth service (login, bearer tokens) is provided here.
 */
@ApiTags('Runtime')
@Public()
@Controller('runtime/:projectId')
export class RuntimeHttpApiController {
  constructor(
    private readonly access: RuntimePublicationService,
    private readonly auth: HttpApiAuthService,
    private readonly http: HttpApiClient,
  ) {}

  @Post('http-api/call')
  @HttpCode(HttpStatus.OK)
  // Per client and project: an HMI page polls its APIs every few seconds and a plant PC can run
  // several project runtimes at once (SCADA Monitor tabs).
  @UseGuards(RuntimeProjectThrottlerGuard)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Call a saved HTTP API datasource of the published project',
  })
  async callHttpApi(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CallHttpApiDto,
  ) {
    await this.access.assertPublished(projectId);
    return callSavedHttpApi(() =>
      this.auth.callFunction(projectId, dto.name, dto.vars ?? {}, 'runtime'),
    );
  }

  @Post('http-api/fetch')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RuntimeProjectThrottlerGuard)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Proxy an ad-hoc HTTP request from a published runtime script',
  })
  async fetchHttpApi(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: FetchHttpApiDto,
  ) {
    await this.access.assertPublished(projectId);
    return this.http.sendDirect(dto);
  }
}
