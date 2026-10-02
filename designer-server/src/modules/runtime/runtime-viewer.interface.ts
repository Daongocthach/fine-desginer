import type { RuntimeAuthMode } from './runtime.constants';

/**
 * Who is looking at a project's runtime, resolved per request by
 * RuntimeViewerGuard.
 *
 * - `designer`: a designer account with project access (mode DESIGNER). Sees
 *   every widget, like the designer preview.
 * - `runtime`: a runtime account of the project (modes PROJECT and PUBLIC).
 * - `anonymous`: nobody signed in (mode PUBLIC only). Sees only widgets that
 *   are not restricted to roles.
 */
export interface RuntimeViewer {
  kind: 'designer' | 'runtime' | 'anonymous';
  projectId: string;
  mode: RuntimeAuthMode;
  /** Sees every widget (no role filtering). */
  unrestricted: boolean;
  /** Runtime role id; null for designers and anonymous viewers. */
  roleId: string | null;
  /** May write tags (still limited to the tags of the widgets it sees). */
  canWrite: boolean;
  /** Designer user id or runtime user id, for the audit log. */
  userId?: string;
}

/** Access token claims of a runtime session. */
export interface RuntimeJwtPayload {
  sub: string;
  /** Project of the account; the token is only valid for this project. */
  pid: string;
  sid: string;
  typ: 'runtime';
  exp?: number;
}
