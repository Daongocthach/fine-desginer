import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { RuntimeAccessPolicy } from './runtime-access-policy';
import type { RuntimeAuthService } from './runtime-auth.service';
import type { RuntimePolicyService } from './runtime-policy';
import { RuntimeViewerService } from './runtime-viewer.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const ROLE_OP = '20000000-0000-4000-8000-000000000001';
const ROLE_GONE = '20000000-0000-4000-8000-000000000009';

function policy(): RuntimeAccessPolicy {
  return {
    loginScreenId: null,
    registration: {
      allowed: false,
      defaultRoleId: ROLE_OP,
      requireApproval: true,
    },
    tokens: { accessTtlMinutes: 15, refreshTtlDays: 7 },
    roles: [
      {
        id: ROLE_OP,
        code: 'OPERATOR',
        name: 'Operator',
        permissions: ['tags.write', 'alarms.ack'],
        startupScreenId: null,
      },
    ],
  };
}

function setup(
  exists = true,
  account: { roleId?: string } | null = { roleId: ROLE_OP },
) {
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue(exists ? { id: PROJECT } : null),
    },
  };
  const runtimeAuth = {
    verifyAccessToken: jest.fn((token: string) =>
      Promise.resolve(
        token.startsWith('runtime:')
          ? { sub: 'runtime-user', pid: token.slice(8), tv: 0, typ: 'runtime' }
          : undefined,
      ),
    ),
    tokenAccount: jest.fn().mockResolvedValue(
      account
        ? {
            id: 'runtime-user',
            employeeCode: 'NV001',
            roleId: account.roleId,
            status: 'ACTIVE',
            tokenVersion: 0,
          }
        : undefined,
    ),
  };
  const policies = {
    current: jest.fn().mockResolvedValue(policy()),
  };
  return new RuntimeViewerService(
    prisma as unknown as PrismaService,
    runtimeAuth as unknown as RuntimeAuthService,
    policies as unknown as RuntimePolicyService,
  );
}

describe('RuntimeViewerService.resolve', () => {
  it('rejects unknown projects', async () => {
    await expect(
      setup(false).resolve(PROJECT, undefined),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets anyone in without a token, as anonymous without permissions', async () => {
    await expect(setup().resolve(PROJECT, undefined)).resolves.toMatchObject({
      kind: 'anonymous',
      roleId: null,
      permissions: [],
      canWrite: false,
    });
  });

  it('maps a runtime token of the project to the published role and its permissions', async () => {
    await expect(
      setup().resolve(PROJECT, `runtime:${PROJECT}`),
    ).resolves.toMatchObject({
      kind: 'runtime',
      roleId: ROLE_OP,
      role: { code: 'OPERATOR' },
      permissions: ['tags.write', 'alarms.ack'],
      canWrite: true,
      employeeCode: 'NV001',
    });
  });

  it('gives no permissions when the active release does not have the account role', async () => {
    await expect(
      setup(true, { roleId: ROLE_GONE }).resolve(PROJECT, `runtime:${PROJECT}`),
    ).resolves.toMatchObject({
      roleId: ROLE_GONE,
      role: null,
      permissions: [],
      canWrite: false,
    });
  });

  it('rejects runtime tokens of another project, revoked accounts and designer tokens', async () => {
    await expect(
      setup().resolve(PROJECT, `runtime:${OTHER}`),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      setup(true, null).resolve(PROJECT, `runtime:${PROJECT}`),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      setup().resolve(PROJECT, 'designer-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
