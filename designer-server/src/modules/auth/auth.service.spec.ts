import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService login', () => {
  it('looks up the account by normalized username', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const prisma = { user: { findUnique } } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {} as JwtService,
      {} as ConfigService,
    );

    await expect(
      service.login({ username: '  ADMIN  ', password: 'Admin@123' }, {}),
    ).rejects.toThrow(
      new UnauthorizedException('Invalid username or password'),
    );
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { username: 'admin' } }),
    );
  });
});

describe('AuthService refresh rotation', () => {
  it('rejects a consumed refresh token and revokes its session', async () => {
    const rawToken = 'consumed-refresh-token';
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const authSessionUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const refreshTokenUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'token-id',
          tokenHash,
          sessionId: 'session-id',
          usedAt: new Date(),
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          session: {
            id: 'session-id',
            expiresAt: new Date(Date.now() + 60_000),
            revokedAt: null,
            user: { status: 'ACTIVE' },
          },
        }),
        updateMany: refreshTokenUpdateMany,
      },
      authSession: { updateMany: authSessionUpdateMany },
      $transaction: jest.fn().mockResolvedValue([]),
    } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {} as JwtService,
      {} as ConfigService,
    );

    await expect(service.refresh(rawToken)).rejects.toThrow(
      new UnauthorizedException('Refresh token reuse detected'),
    );
    expect(authSessionUpdateMany).toHaveBeenCalledWith({
      where: { id: 'session-id', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(refreshTokenUpdateMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-id', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
