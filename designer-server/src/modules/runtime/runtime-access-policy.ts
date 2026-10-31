import { Prisma } from '@prisma/client';
import {
  RUNTIME_ACCESS_TOKEN_TTL_MINUTES,
  RUNTIME_PERMISSIONS,
  RUNTIME_REFRESH_TOKEN_TTL_DAYS,
  type RuntimePermission,
} from './runtime.constants';

export interface RuntimePolicyRole {
  id: string;
  code: string;
  name: string;
  permissions: RuntimePermission[];
  startupScreenId: string | null;
}

/**
 * Runtime access rules of a project as published with a release
 * (`snapshot.runtimeAccess`). The runtime applies the rules of the active
 * release, so role and permission edits take effect when published and a
 * rollback restores the earlier rules. Anyone opens the runtime: viewers who
 * are not signed in see the screens open to every role.
 */
export interface RuntimeAccessPolicy {
  /** The project's own sign-in screen; viewers who may not open a screen are sent there. */
  loginScreenId: string | null;
  registration: {
    allowed: boolean;
    /** Role of self-registered accounts (always one of `roles` when set). */
    defaultRoleId: string | null;
    requireApproval: boolean;
  };
  tokens: { accessTtlMinutes: number; refreshTtlDays: number };
  roles: RuntimePolicyRole[];
}

type Db = Pick<Prisma.TransactionClient, 'project' | 'projectRuntimeRole'>;

/** The project's current (draft) runtime rules, as the next release will publish them. */
export async function buildRuntimeAccessPolicy(
  db: Db,
  projectId: string,
): Promise<RuntimeAccessPolicy> {
  const [project, roles] = await Promise.all([
    db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        runtimeLoginScreenId: true,
        runtimeAllowRegister: true,
        runtimeRequireApproval: true,
        runtimeDefaultRoleId: true,
        runtimeAccessTokenTtlMinutes: true,
        runtimeRefreshTokenTtlDays: true,
      },
    }),
    db.projectRuntimeRole.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        permissions: true,
        startupScreenId: true,
      },
    }),
  ]);
  const policyRoles = roles.map((role) => ({
    ...role,
    permissions: permissionList(role.permissions),
  }));
  return {
    loginScreenId: project.runtimeLoginScreenId,
    registration: {
      allowed: project.runtimeAllowRegister,
      defaultRoleId: policyRoles.some(
        (role) => role.id === project.runtimeDefaultRoleId,
      )
        ? project.runtimeDefaultRoleId
        : (policyRoles[0]?.id ?? null),
      requireApproval: project.runtimeRequireApproval,
    },
    tokens: {
      accessTtlMinutes: project.runtimeAccessTokenTtlMinutes,
      refreshTtlDays: project.runtimeRefreshTokenTtlDays,
    },
    roles: policyRoles,
  };
}

/** Policy published in a snapshot; undefined for releases published before runtime access was part of releases. */
export function policyFromSnapshot(
  value: unknown,
): RuntimeAccessPolicy | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Partial<RuntimeAccessPolicy>;
  if (!Array.isArray(raw.roles) || !raw.registration || !raw.tokens)
    return undefined;
  return {
    loginScreenId:
      typeof raw.loginScreenId === 'string' ? raw.loginScreenId : null,
    registration: {
      allowed: raw.registration.allowed === true,
      defaultRoleId:
        typeof raw.registration.defaultRoleId === 'string'
          ? raw.registration.defaultRoleId
          : null,
      requireApproval: raw.registration.requireApproval !== false,
    },
    tokens: {
      accessTtlMinutes: clampInt(
        raw.tokens.accessTtlMinutes,
        RUNTIME_ACCESS_TOKEN_TTL_MINUTES,
      ),
      refreshTtlDays: clampInt(
        raw.tokens.refreshTtlDays,
        RUNTIME_REFRESH_TOKEN_TTL_DAYS,
      ),
    },
    roles: raw.roles
      .filter((role): role is RuntimePolicyRole =>
        Boolean(role && typeof role.id === 'string'),
      )
      .map((role) => ({
        id: role.id,
        code: String(role.code ?? ''),
        name: String(role.name ?? ''),
        permissions: permissionList(role.permissions),
        startupScreenId:
          typeof role.startupScreenId === 'string'
            ? role.startupScreenId
            : null,
      })),
  };
}

function permissionList(value: unknown): RuntimePermission[] {
  return Array.isArray(value)
    ? (RUNTIME_PERMISSIONS as readonly string[]).filter(
        (code): code is RuntimePermission => value.includes(code),
      )
    : [];
}

function clampInt(
  value: unknown,
  range: { min: number; max: number; default: number },
): number {
  return typeof value === 'number' && Number.isInteger(value)
    ? Math.min(range.max, Math.max(range.min, value))
    : range.default;
}
