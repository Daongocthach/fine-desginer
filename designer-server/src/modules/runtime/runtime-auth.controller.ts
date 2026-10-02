import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { RuntimeLoginDto, RuntimeRegisterDto } from './dto/runtime-auth.dto';
import { RuntimeAuthService } from './runtime-auth.service';
import { RUNTIME_REFRESH_COOKIE } from './runtime.constants';
import { assertTrustedOrigin, runtimeCookieOptions } from './runtime-http';
import {
  CurrentRuntimeViewer,
  RuntimeViewerGuard,
} from './runtime-viewer.guard';
import type { RuntimeViewer } from './runtime-viewer.interface';

/**
 * Sign-in of a project's runtime accounts. Public for the designer guard: the
 * project's runtime mode decides what is allowed. The refresh cookie is
 * HttpOnly and scoped to `/api/runtime/:projectId/auth`.
 */
@ApiTags('Runtime authentication')
@Public()
@Controller('runtime/:projectId')
export class RuntimeAuthController {
  constructor(
    private readonly auth: RuntimeAuthService,
    private readonly config: ConfigService,
  ) {}

  @Get('access')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'How the runtime of a project is accessed (mode, registration)',
  })
  access(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.auth.accessInfo(projectId);
  }

  @Post('auth/register')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Register a runtime account; it waits for approval',
  })
  register(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeRegisterDto,
    @Req() request: Request,
  ) {
    assertTrustedOrigin(this.config, request);
    return this.auth.register(projectId, dto);
  }

  @Post('auth/login')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Sign in with a runtime account of the project' })
  async login(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: RuntimeLoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(this.config, request);
    const result = await this.auth.login(projectId, dto, {
      userAgent: request.get('user-agent'),
      ipAddress: request.ip,
    });
    response.cookie(
      RUNTIME_REFRESH_COOKIE,
      result.refreshToken,
      runtimeCookieOptions(this.config, projectId),
    );
    const { refreshToken: _, ...body } = result;
    return body;
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Rotate the runtime refresh token and issue an access token',
  })
  async refresh(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(this.config, request);
    const token = request.cookies?.[RUNTIME_REFRESH_COOKIE] as
      string | undefined;
    if (!token) throw new UnauthorizedException('Missing refresh token');
    try {
      const result = await this.auth.refresh(projectId, token);
      response.cookie(
        RUNTIME_REFRESH_COOKIE,
        result.refreshToken,
        runtimeCookieOptions(this.config, projectId),
      );
      const { refreshToken: _, ...body } = result;
      return body;
    } catch (error) {
      this.clearCookie(response, projectId);
      throw error;
    }
  }

  @Post('auth/logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Revoke the current runtime session' })
  async logout(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    assertTrustedOrigin(this.config, request);
    await this.auth.logout(
      projectId,
      request.cookies?.[RUNTIME_REFRESH_COOKIE] as string | undefined,
    );
    this.clearCookie(response, projectId);
  }

  @Get('viewer')
  @UseGuards(RuntimeViewerGuard)
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Who is viewing the runtime (kind, role, write permission)',
  })
  viewer(@CurrentRuntimeViewer() viewer: RuntimeViewer) {
    return {
      kind: viewer.kind,
      mode: viewer.mode,
      roleId: viewer.roleId,
      canWrite: viewer.canWrite,
      unrestricted: viewer.unrestricted,
    };
  }

  private clearCookie(response: Response, projectId: string) {
    const { maxAge: _, ...options } = runtimeCookieOptions(
      this.config,
      projectId,
    );
    response.clearCookie(RUNTIME_REFRESH_COOKIE, options);
  }
}
