import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CookieOptions, Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Register and create a secure auth session' })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const result = await this.authService.register(dto, this.metadata(request));
    this.setRefreshCookie(response, result.refreshToken, result.persistent);
    const { refreshToken: _, persistent: __, ...body } = result;
    return body;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Authenticate and create a secure auth session' })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const result = await this.authService.login(dto, this.metadata(request));
    this.setRefreshCookie(response, result.refreshToken, result.persistent);
    const { refreshToken: _, persistent: __, ...body } = result;
    return body;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Rotate the refresh token and issue an access token',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const refreshToken = request.cookies?.[this.cookieName()] as
      string | undefined;
    if (!refreshToken) throw new UnauthorizedException('Missing refresh token');
    try {
      const result = await this.authService.refresh(refreshToken);
      this.setRefreshCookie(response, result.refreshToken, result.persistent);
      const { refreshToken: _, persistent: __, ...body } = result;
      return body;
    } catch (error) {
      this.clearRefreshCookie(response);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Revoke the current auth session' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    const refreshToken = request.cookies?.[this.cookieName()] as
      string | undefined;
    await this.authService.logout(refreshToken);
    this.clearRefreshCookie(response);
  }

  @Public()
  @Get('options')
  @ApiOperation({ summary: 'Sign-in options shown on the login page' })
  options() {
    return {
      allowRegistration:
        this.config.get<boolean>('ALLOW_REGISTRATION') !== false,
    };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user);
  }

  @Patch('me')
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user, dto);
  }

  @Patch('password')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, dto);
  }

  @Post('delete-account')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Delete the signed-in account (password confirmed)',
  })
  async deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteAccountDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    await this.authService.deleteAccount(user, dto);
    this.clearRefreshCookie(response);
  }

  private metadata(request: Request) {
    return {
      userAgent: request.get('user-agent'),
      ipAddress: request.ip,
    };
  }

  private cookieName() {
    return this.config.get<string>('REFRESH_COOKIE_NAME', 'fine_refresh_token');
  }

  /**
   * COOKIE_SECURE: "true"/"false", or "auto" = Secure only when the request
   * arrived over HTTPS (behind nginx via trust proxy + X-Forwarded-Proto), so
   * one install serves both HTTPS and plain-HTTP plant networks.
   */
  private cookieOptions(request: Request): CookieOptions {
    const isProduction = this.config.get<string>('NODE_ENV') === 'production';
    const configuredSameSite = this.config
      .get<string>('COOKIE_SAME_SITE', 'lax')
      .toLowerCase();
    const sameSite: 'strict' | 'lax' | 'none' =
      configuredSameSite === 'none' || configuredSameSite === 'strict'
        ? configuredSameSite
        : 'lax';
    const configuredSecure = this.config.get<string>('COOKIE_SECURE');
    const secure =
      configuredSecure === 'auto'
        ? request.secure
        : configuredSecure !== undefined
          ? configuredSecure === 'true'
          : isProduction || sameSite === 'none';

    return {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api/auth',
      maxAge:
        this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) *
        24 *
        60 *
        60 *
        1000,
    };
  }

  private assertTrustedOrigin(request: Request): void {
    const origin = request.get('origin');
    if (!origin) {
      throw new ForbiddenException('Missing request origin');
    }

    const allowedOrigins = this.config
      .get<string>('CORS_ORIGINS', 'http://localhost:5173')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (!allowedOrigins.includes('*') && !allowedOrigins.includes(origin)) {
      throw new ForbiddenException('Untrusted request origin');
    }
  }

  /** A non-persistent ("remember me" off) session gets a browser-session cookie: no maxAge. */
  private setRefreshCookie(
    response: Response,
    token: string,
    persistent: boolean,
  ) {
    const { maxAge, ...options } = this.cookieOptions(response.req);
    response.cookie(
      this.cookieName(),
      token,
      persistent ? { ...options, maxAge } : options,
    );
  }

  private clearRefreshCookie(response: Response) {
    const { maxAge: _, ...options } = this.cookieOptions(response.req);
    response.clearCookie(this.cookieName(), options);
  }
}
