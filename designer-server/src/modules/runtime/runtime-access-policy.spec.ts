import type { PrismaService } from '../../database/prisma.service';
import {
  buildRuntimeAccessPolicy,
  policyFromSnapshot,
} from './runtime-access-policy';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const VIEWER = '20000000-0000-4000-8000-000000000001';
const OPERATOR = '20000000-0000-4000-8000-000000000002';

function prisma(defaultRoleId: string | null) {
  return {
    project: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        runtimeLoginScreenId: 'login-screen',
        runtimeAllowRegister: true,
        runtimeRequireApproval: false,
        runtimeDefaultRoleId: defaultRoleId,
        runtimeAccessTokenTtlMinutes: 30,
        runtimeRefreshTokenTtlDays: 14,
      }),
    },
    projectRuntimeRole: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: VIEWER,
          code: 'VIEWER',
          name: 'Viewer',
          permissions: [],
          startupScreenId: null,
        },
        {
          id: OPERATOR,
          code: 'OPERATOR',
          name: 'Operator',
          permissions: ['tags.write', 'bogus'],
          startupScreenId: 's1',
        },
      ]),
    },
  } as unknown as PrismaService;
}

describe('runtime access policy', () => {
  it('captures the draft settings and roles of the project', async () => {
    await expect(
      buildRuntimeAccessPolicy(prisma(OPERATOR), PROJECT),
    ).resolves.toEqual({
      loginScreenId: 'login-screen',
      registration: {
        allowed: true,
        defaultRoleId: OPERATOR,
        requireApproval: false,
      },
      tokens: { accessTtlMinutes: 30, refreshTtlDays: 14 },
      roles: [
        {
          id: VIEWER,
          code: 'VIEWER',
          name: 'Viewer',
          permissions: [],
          startupScreenId: null,
        },
        // Unknown permission codes are dropped.
        {
          id: OPERATOR,
          code: 'OPERATOR',
          name: 'Operator',
          permissions: ['tags.write'],
          startupScreenId: 's1',
        },
      ],
    });
  });

  it('falls back to the first role when no (or a deleted) default role is set', async () => {
    const policy = await buildRuntimeAccessPolicy(prisma(null), PROJECT);
    expect(policy.registration.defaultRoleId).toBe(VIEWER);
  });

  it('reads published policies defensively and ignores releases without one', () => {
    expect(policyFromSnapshot(undefined)).toBeUndefined();
    expect(policyFromSnapshot({ loginScreenId: 'x' })).toBeUndefined();
    expect(
      policyFromSnapshot({
        loginScreenId: 42,
        registration: { allowed: 'yes', defaultRoleId: 5 },
        tokens: { accessTtlMinutes: 99_999, refreshTtlDays: 'x' },
        roles: [
          {
            id: VIEWER,
            code: 'VIEWER',
            name: 'Viewer',
            permissions: ['users.view'],
          },
          null,
        ],
      }),
    ).toEqual({
      loginScreenId: null,
      registration: {
        allowed: false,
        defaultRoleId: null,
        requireApproval: true,
      },
      tokens: { accessTtlMinutes: 1440, refreshTtlDays: 7 },
      roles: [
        {
          id: VIEWER,
          code: 'VIEWER',
          name: 'Viewer',
          permissions: ['users.view'],
          startupScreenId: null,
        },
      ],
    });
  });
});
