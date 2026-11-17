import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

function setup(cookieSecure: string | undefined) {
  const config = new ConfigService({
    NODE_ENV: 'production',
    CORS_ORIGINS: '*',
    ...(cookieSecure === undefined ? {} : { COOKIE_SECURE: cookieSecure }),
  });
  const authService = {
    login: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
  } as unknown as AuthService;
  return new AuthController(authService, config);
}

async function loginSecureFlag(cookieSecure: string | undefined, https: boolean) {
  const request = {
    secure: https,
    get: (name: string) => (name === 'origin' ? 'http://plant' : undefined),
    headers: {},
    ip: '10.0.0.1',
  } as unknown as Request;
  const cookie = jest.fn();
  const response = { req: request, cookie } as unknown as Response;
  await setup(cookieSecure).login(
    { username: 'admin', password: 'secret-password' } as never,
    request,
    response,
  );
  return (cookie.mock.calls[0][2] as { secure: boolean }).secure;
}

describe('AuthController refresh cookie Secure flag', () => {
  it('follows the request scheme with COOKIE_SECURE=auto', async () => {
    await expect(loginSecureFlag('auto', false)).resolves.toBe(false);
    await expect(loginSecureFlag('auto', true)).resolves.toBe(true);
  });

  it('honours explicit true/false and defaults to Secure in production', async () => {
    await expect(loginSecureFlag('true', false)).resolves.toBe(true);
    await expect(loginSecureFlag('false', true)).resolves.toBe(false);
    await expect(loginSecureFlag(undefined, false)).resolves.toBe(true);
  });
});
