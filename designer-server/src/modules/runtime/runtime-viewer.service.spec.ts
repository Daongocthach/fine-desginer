import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../database/prisma.service';
import type { JwtStrategy } from '../auth/jwt.strategy';
import type { RuntimeAuthService } from './runtime-auth.service';
import { RuntimeViewerService } from './runtime-viewer.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';

function setup(
  mode: string | null,
  overrides: {
    member?: string | null;
    runtimeToken?: boolean;
    designerRole?: string;
  } = {},
) {
  const prisma = {
    project: {
      findUnique: jest
        .fn()
        .mockResolvedValue(mode ? { runtimeAuthMode: mode } : null),
    },
    projectMember: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.member === null
            ? null
            : { permission: overrides.member ?? 'EDIT' },
        ),
    },
  };
  const runtimeAuth = {
    verifyAccessToken: jest.fn((token: string) =>
      Promise.resolve(
        overrides.runtimeToken && token.startsWith('runtime:')
          ? {
              sub: 'runtime-user',
              pid: token.slice(8),
              sid: 'session',
              typ: 'runtime',
            }
          : undefined,
      ),
    ),
    sessionUser: jest
      .fn()
      .mockResolvedValue({
        id: 'runtime-user',
        role: { id: 'role-op', canWrite: true },
      }),
  };
  const jwt = {
    verifyAsync: jest.fn((token: string) =>
      token === 'designer'
        ? Promise.resolve({ sub: 'designer-user', sid: 's' })
        : Promise.reject(new Error('bad')),
    ),
  };
  const jwtStrategy = {
    validate: jest
      .fn()
      .mockResolvedValue({
        id: 'designer-user',
        role: overrides.designerRole ?? 'ENGINEER',
      }),
  };
  const config = { getOrThrow: () => 'secret' };
  return new RuntimeViewerService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    config as unknown as ConfigService,
    jwtStrategy as unknown as JwtStrategy,
    runtimeAuth as unknown as RuntimeAuthService,
  );
}

describe('RuntimeViewerService.resolve', () => {
  it('rejects unknown projects', async () => {
    await expect(
      setup(null).resolve(PROJECT, undefined),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets anonymous viewers in only for PUBLIC projects, read-only and role-filtered', async () => {
    await expect(
      setup('PUBLIC').resolve(PROJECT, undefined),
    ).resolves.toMatchObject({
      kind: 'anonymous',
      unrestricted: false,
      roleId: null,
      canWrite: false,
    });
    await expect(
      setup('PROJECT').resolve(PROJECT, undefined),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      setup('DESIGNER').resolve(PROJECT, undefined),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('maps a runtime token of the project to its role', async () => {
    const service = setup('PROJECT', { runtimeToken: true });
    await expect(
      service.resolve(PROJECT, `runtime:${PROJECT}`),
    ).resolves.toMatchObject({
      kind: 'runtime',
      roleId: 'role-op',
      canWrite: true,
      unrestricted: false,
    });
  });

  it('rejects runtime tokens of another project and in DESIGNER mode', async () => {
    await expect(
      setup('PROJECT', { runtimeToken: true }).resolve(
        PROJECT,
        `runtime:${OTHER}`,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      setup('DESIGNER', { runtimeToken: true }).resolve(
        PROJECT,
        `runtime:${PROJECT}`,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('lets project members in unrestricted; OPERATOR accounts cannot write', async () => {
    await expect(
      setup('DESIGNER').resolve(PROJECT, 'designer'),
    ).resolves.toMatchObject({
      kind: 'designer',
      unrestricted: true,
      canWrite: true,
    });
    await expect(
      setup('DESIGNER', { member: 'VIEW' }).resolve(PROJECT, 'designer'),
    ).resolves.toMatchObject({
      canWrite: false,
    });
    await expect(
      setup('PROJECT', { designerRole: 'OPERATOR' }).resolve(
        PROJECT,
        'designer',
      ),
    ).resolves.toMatchObject({
      canWrite: false,
    });
  });

  it('rejects designer accounts without project access', async () => {
    await expect(
      setup('DESIGNER', { member: null }).resolve(PROJECT, 'designer'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
