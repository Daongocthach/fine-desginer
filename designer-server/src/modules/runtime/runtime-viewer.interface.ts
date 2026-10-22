import type { RuntimePolicyRole } from './runtime-policy';
import type { RuntimeAuthMode, RuntimePermission } from './runtime.constants';

/**
 * Who is looking at a project's runtime, resolved per request by
 * RuntimeViewerGuard. Designer accounts never open the runtime.
 *
 * - `runtime`: a runtime account of the project.
 * - `anonymous`: nobody signed in (mode PUBLIC only). Sees only screens and
 *   widgets that are not restricted to roles, and may not write.
 */
export interface RuntimeViewer {
  kind: 'runtime' | 'anonymous';
  projectId: string;
  mode: RuntimeAuthMode;
  /** Role of the account; null for anonymous viewers. */
  roleId: string | null;
  /** The role as published with the active release; null when that release does not have it. */
  role: RuntimePolicyRole | null;
  permissions: RuntimePermission[];
  /** `tags.write`: may write tags (still limited to the tags of the widgets it sees). */
  canWrite: boolean;
  /** Runtime account id, for the audit log. */
  userId?: string;
  employeeCode?: string;
}

/** Access token claims of a runtime account. */
export interface RuntimeJwtPayload {
  sub: string;
  /** Project of the account; the token is only valid for this project. */
  pid: string;
  /** Token version of the account: locking it or a new password invalidates older tokens. */
  tv: number;
  typ: 'runtime';
  exp?: number;
}
