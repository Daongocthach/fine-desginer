/** JWT audience of runtime (project) accounts; designer API tokens use `fine-designer-api`. */
export const RUNTIME_JWT_AUDIENCE = 'fine-runtime-api';
export const RUNTIME_JWT_ISSUER = 'fine-designer-server';

/**
 * Who may open the runtime: the project's runtime accounts only (`PROJECT`),
 * or anyone with optional sign-in (`PUBLIC`). Designer accounts never do.
 */
export const RUNTIME_AUTH_MODES = ['PROJECT', 'PUBLIC'] as const;
export type RuntimeAuthMode = (typeof RUNTIME_AUTH_MODES)[number];

/**
 * What a runtime role may do besides seeing its screens and widgets:
 * - `tags.write`: write tags and variables from the widgets it sees;
 * - `alarms.ack`: acknowledge alarms;
 * - `users.view`: list the project's runtime accounts in the runtime;
 * - `users.manage`: approve, lock, change the role of and reset runtime accounts.
 */
export const RUNTIME_PERMISSIONS = [
  'tags.write',
  'alarms.ack',
  'users.view',
  'users.manage',
] as const;
export type RuntimePermission = (typeof RUNTIME_PERMISSIONS)[number];

/** Roles every project starts with (system roles: renamable, not deletable). */
export const DEFAULT_RUNTIME_ROLES = [
  { code: 'VIEWER', name: 'Viewer', permissions: [], sortOrder: 10, isSystem: true },
  {
    code: 'OPERATOR',
    name: 'Operator',
    permissions: ['tags.write', 'alarms.ack'],
    sortOrder: 20,
    isSystem: true,
  },
  {
    code: 'SUPERVISOR',
    name: 'Supervisor',
    permissions: ['tags.write', 'alarms.ack', 'users.view', 'users.manage'],
    sortOrder: 30,
    isSystem: true,
  },
] satisfies ReadonlyArray<{
  code: string;
  name: string;
  permissions: RuntimePermission[];
  sortOrder: number;
  isSystem: boolean;
}>;

/** Token lifetimes a project may choose. */
export const RUNTIME_ACCESS_TOKEN_TTL_MINUTES = { min: 1, max: 1440, default: 15 } as const;
export const RUNTIME_REFRESH_TOKEN_TTL_DAYS = { min: 1, max: 365, default: 7 } as const;

/** Failed sign-ins of one employee code within the window before sign-in is refused. */
export const RUNTIME_LOGIN_MAX_FAILURES = 5;
export const RUNTIME_LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;

/** Refresh cookie of runtime sessions; its path is scoped to one project. */
export const RUNTIME_REFRESH_COOKIE = 'fine_runtime_refresh';

export function runtimeCookiePath(projectId: string): string {
  return `/api/runtime/${projectId}/auth`;
}
