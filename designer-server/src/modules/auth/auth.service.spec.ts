import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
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

describe('AuthService login "remember me"', () => {
  async function loginWith(remember: boolean | undefined) {
    const passwordHash = await bcrypt.hash('Admin@123', 4);
    const create = jest.fn().mockResolvedValue({ id: 'session-id' });
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-id',
          username: 'admin',
          displayName: 'Admin',
          role: 'ADMIN',
          status: 'ACTIVE',
          accessRole: { rolePermissions: [] },
          passwordHash,
        }),
      },
      authSession: { create },
    } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {
        signAsync: jest.fn().mockResolvedValue('access'),
      } as unknown as JwtService,
      new ConfigService({
        REFRESH_TOKEN_TTL_DAYS: 7,
        SESSION_TOKEN_TTL_HOURS: 12,
      }),
    );
    const before = Date.now();
    const result = await service.login(
      { username: 'admin', password: 'Admin@123', remember },
      {},
    );
    const data = create.mock.calls[0][0].data as {
      persistent: boolean;
      expiresAt: Date;
    };
    return { result, data, ttlMs: data.expiresAt.getTime() - before };
  }

  it('keeps a persistent 7-day session by default and when ticked', async () => {
    for (const remember of [undefined, true]) {
      const { result, data, ttlMs } = await loginWith(remember);
      expect(result.persistent).toBe(true);
      expect(data.persistent).toBe(true);
      expect(Math.round(ttlMs / 3_600_000)).toBe(7 * 24);
    }
  });

  it('issues a 12-hour browser session when unticked', async () => {
    const { result, data, ttlMs } = await loginWith(false);
    expect(result.persistent).toBe(false);
    expect(data.persistent).toBe(false);
    expect(Math.round(ttlMs / 3_600_000)).toBe(12);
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

describe('AuthService deleteAccount', () => {
  const actor = { id: 'user-1', username: 'an', role: 'ENGINEER' } as AuthUser;

  async function setup(overrides: {
    role?: string;
    otherAdmins?: number;
    ownedProjects?: number;
  }) {
    const passwordHash = await bcrypt.hash('secret', 4);
    const userDelete = jest.fn().mockResolvedValue({});
    const prisma = {
      user: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          username: 'an',
          passwordHash,
          role: overrides.role ?? 'ENGINEER',
          status: 'ACTIVE',
        }),
        count: jest.fn().mockResolvedValue(overrides.otherAdmins ?? 0),
        delete: userDelete,
      },
      project: {
        count: jest.fn().mockResolvedValue(overrides.ownedProjects ?? 0),
      },
    } as unknown as PrismaService;
    const service = new AuthService(
      prisma,
      {} as JwtService,
      {} as ConfigService,
    );
    return { service, userDelete };
  }

  it('refuses a wrong password', async () => {
    const { service, userDelete } = await setup({});
    await expect(
      service.deleteAccount(actor, { password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(userDelete).not.toHaveBeenCalled();
  });

  it('refuses the last active administrator', async () => {
    const { service, userDelete } = await setup({
      role: 'ADMIN',
      otherAdmins: 0,
    });
    await expect(
      service.deleteAccount(actor, { password: 'secret' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(userDelete).not.toHaveBeenCalled();
  });

  it('refuses while the account still owns projects', async () => {
    const { service, userDelete } = await setup({ ownedProjects: 2 });
    await expect(
      service.deleteAccount(actor, { password: 'secret' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'OWNS_PROJECTS' }),
    });
    expect(userDelete).not.toHaveBeenCalled();
  });

  it('deletes the account when the checks pass', async () => {
    const { service, userDelete } = await setup({
      role: 'ADMIN',
      otherAdmins: 1,
    });
    await service.deleteAccount(actor, { password: 'secret' });
    expect(userDelete).toHaveBeenCalledWith({ where: { id: 'user-1' } });
  });
});
