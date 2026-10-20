import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import {
  ACCESS_TOKEN_PREFIX,
  AccessTokensService,
  hashAccessToken,
} from './access-tokens.service';

const user = {
  id: '10000000-0000-4000-8000-000000000001',
  username: 'engineer',
  role: 'ENGINEER',
  sessionId: 'session-id',
};

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: '30000000-0000-4000-8000-000000000001',
    scope: 'WRITE',
    expiresAt: null,
    revokedAt: null,
    lastUsedAt: new Date(),
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      status: 'ACTIVE',
      accessRole: {
        rolePermissions: [{ permission: { code: 'project.edit' } }],
      },
    },
    ...overrides,
  };
}

function setup(found: unknown = row()) {
  const tokens = {
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: 'new-id', ...data }),
    ),
    findUnique: jest.fn().mockResolvedValue(found),
    update: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const audit = { log: jest.fn() };
  const service = new AccessTokensService(
    { personalAccessToken: tokens } as unknown as PrismaService,
    audit as never,
  );
  return { service, tokens, audit };
}

describe('AccessTokensService', () => {
  it('returns the token once and stores only its hash', async () => {
    const { service, tokens, audit } = setup();
    const created = await service.create(user, {
      name: ' Claude ',
      scope: 'WRITE',
      expiresInDays: 30,
    });
    expect(created.token.startsWith(ACCESS_TOKEN_PREFIX)).toBe(true);
    const data = tokens.create.mock.calls[0][0].data;
    expect(data.tokenHash).toBe(hashAccessToken(created.token));
    expect(JSON.stringify(data)).not.toContain(created.token);
    expect(data.name).toBe('Claude');
    expect(data.prefix).toBe(created.token.slice(0, 12));
    expect((data.expiresAt as Date).getTime()).toBeGreaterThan(Date.now());
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain(created.token);
  });

  it('limits the number of active tokens', async () => {
    const { service, tokens } = setup();
    tokens.count.mockResolvedValue(20);
    await expect(
      service.create(user, { name: 'x', scope: 'READ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('authenticates a valid token as its user', async () => {
    const { service, tokens } = setup();
    const auth = await service.authenticate(`${ACCESS_TOKEN_PREFIX}abc`);
    expect(tokens.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: hashAccessToken(`${ACCESS_TOKEN_PREFIX}abc`) },
      }),
    );
    expect(auth).toEqual({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        permissions: ['project.edit'],
        sessionId: 'pat:30000000-0000-4000-8000-000000000001',
      },
      scope: 'WRITE',
      tokenId: '30000000-0000-4000-8000-000000000001',
    });
  });

  it.each([
    ['revoked', { revokedAt: new Date() }],
    ['expired', { expiresAt: new Date(Date.now() - 1000) }],
    ['of a disabled user', { user: { ...row().user, status: 'DISABLED' } }],
    ['with an unknown scope', { scope: 'ADMIN' }],
  ])('rejects a token %s', async (_label, overrides) => {
    const { service } = setup(row(overrides));
    await expect(
      service.authenticate(`${ACCESS_TOKEN_PREFIX}abc`),
    ).resolves.toBeNull();
  });

  it('rejects unknown tokens and other bearer formats without a lookup', async () => {
    const { service, tokens } = setup(null);
    await expect(service.authenticate('eyJhbGciOi.jwt')).resolves.toBeNull();
    expect(tokens.findUnique).not.toHaveBeenCalled();
    await expect(
      service.authenticate(`${ACCESS_TOKEN_PREFIX}unknown`),
    ).resolves.toBeNull();
  });

  it('refreshes lastUsedAt at most once a minute', async () => {
    const { service, tokens } = setup(row({ lastUsedAt: new Date() }));
    await service.authenticate(`${ACCESS_TOKEN_PREFIX}abc`);
    expect(tokens.update).not.toHaveBeenCalled();
    tokens.findUnique.mockResolvedValue(
      row({ lastUsedAt: new Date(Date.now() - 120_000) }),
    );
    await service.authenticate(`${ACCESS_TOKEN_PREFIX}abc`);
    expect(tokens.update).toHaveBeenCalledTimes(1);
  });

  it('revokes only the caller’s own active token', async () => {
    const { service, tokens } = setup();
    await service.revoke(user, 'token-id');
    expect(tokens.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'token-id', userId: user.id, revokedAt: null },
      }),
    );
    tokens.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.revoke(user, 'other')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
