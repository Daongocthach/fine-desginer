import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request } from 'express';
import { runtimeCookiePath } from './runtime.constants';

/**
 * Same cookie policy as the designer refresh cookie, scoped to one project's
 * runtime auth routes; it lives as long as the project's refresh tokens.
 */
export function runtimeCookieOptions(
  config: ConfigService,
  projectId: string,
  refreshTtlDays: number,
): CookieOptions {
  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const configured = config
    .get<string>('COOKIE_SAME_SITE', 'lax')
    .toLowerCase();
  const sameSite: 'strict' | 'lax' | 'none' =
    configured === 'none' || configured === 'strict' ? configured : 'lax';
  const secure =
    config.get<string>('COOKIE_SECURE') !== undefined
      ? config.get<string>('COOKIE_SECURE') === 'true'
      : isProduction || sameSite === 'none';
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: runtimeCookiePath(projectId),
    maxAge: refreshTtlDays * 24 * 60 * 60 * 1000,
  };
}

/** Cookie-authenticated routes only accept requests from configured origins (CSRF). */
export function assertTrustedOrigin(
  config: ConfigService,
  request: Request,
): void {
  const origin = request.get('origin');
  if (!origin) throw new ForbiddenException('Missing request origin');
  const allowed = config
    .get<string>('CORS_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (!allowed.includes('*') && !allowed.includes(origin))
    throw new ForbiddenException('Untrusted request origin');
}
