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

function policy(mode: 'PROJECT' | 'PUBLIC'): RuntimeAccessPolicy {
  return {
    mode,
    registration: { allowed: false, defaultRoleId: ROLE_OP, requireApproval: true },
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
  mode: 'PROJECT' | 'PUBLIC' | null,
  account: { roleId?: string } | null = { roleId: ROLE_OP },
) {
  const prisma = {
    project: {
      findUnique: jest.fn().mockResolvedValue(mode ? { id: PROJECT } : null),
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
        ? { id: 'runtime-user', employeeCode: 'NV001', roleId: account.roleId, status: 'ACTIVE', tokenVersion: 0 }
        : undefined,
    ),
  };
  const policies = {
    current: jest.fn().mockResolvedValue(policy(mode ?? 'PROJECT')),
  };
  return new RuntimeViewerService(
    prisma as unknown as PrismaService,
    runtimeAuth as unknown as RuntimeAuthService,
    policies as unknown as RuntimePolicyService,
  );
}

describe('RuntimeViewerService.resolve', () => {
  it('rejects unknown projects', async () => {
    await expect(setup(null).resolve(PROJECT, undefined)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets anonymous viewers in only for PUBLIC projects, without permissions', async () => {
    await expect(setup('PUBLIC').resolve(PROJECT, undefined)).resolves.toMatchObject({
      kind: 'anonymous',
      roleId: null,
      permissions: [],
      canWrite: false,
    });
    await expect(setup('PROJECT').resolve(PROJECT, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('maps a runtime token of the project to the published role and its permissions', async () => {
    await expect(setup('PROJECT').resolve(PROJECT, `runtime:${PROJECT}`)).resolves.toMatchObject({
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
      setup('PROJECT', { roleId: ROLE_GONE }).resolve(PROJECT, `runtime:${PROJECT}`),
    ).resolves.toMatchObject({ roleId: ROLE_GONE, role: null, permissions: [], canWrite: false });
  });

  it('rejects runtime tokens of another project, revoked accounts and designer tokens', async () => {
    await expect(setup('PROJECT').resolve(PROJECT, `runtime:${OTHER}`)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(setup('PROJECT', null).resolve(PROJECT, `runtime:${PROJECT}`)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(setup('PUBLIC').resolve(PROJECT, 'designer-token')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
