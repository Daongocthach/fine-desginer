/** JWT audience of runtime (project) accounts; designer API tokens use `fine-designer-api`. */
export const RUNTIME_JWT_AUDIENCE = 'fine-runtime-api';
export const RUNTIME_JWT_ISSUER = 'fine-designer-server';

export const RUNTIME_AUTH_MODES = ['DESIGNER', 'PROJECT', 'PUBLIC'] as const;
export type RuntimeAuthMode = (typeof RUNTIME_AUTH_MODES)[number];

export const RUNTIME_USER_STATUSES = ['PENDING', 'ACTIVE', 'DISABLED'] as const;
export type RuntimeUserStatus = (typeof RUNTIME_USER_STATUSES)[number];

/** Roles every project starts with (also backfilled by migration 023). */
export const DEFAULT_RUNTIME_ROLES = [
  { code: 'VIEWER', name: 'Viewer', canWrite: false, sortOrder: 10 },
  { code: 'OPERATOR', name: 'Operator', canWrite: true, sortOrder: 20 },
  { code: 'SUPERVISOR', name: 'Supervisor', canWrite: true, sortOrder: 30 },
] as const;

/** Refresh cookie of runtime sessions; its path is scoped to one project. */
export const RUNTIME_REFRESH_COOKIE = 'fine_runtime_refresh';

export function runtimeCookiePath(projectId: string): string {
  return `/api/runtime/${projectId}/auth`;
}
