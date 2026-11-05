import type { ProjectStatusType } from '@/features/projects/types'

/** `PENDING`: self-registered, waiting for approval. `LOCKED`: cannot sign in. */
export type RuntimeUserStatus = 'PENDING' | 'ACTIVE' | 'LOCKED'

/** What a runtime role may do besides seeing its screens and widgets (same codes as the server). */
export type RuntimePermission = 'tags.write' | 'alarms.ack' | 'users.view' | 'users.manage'

/**
 * How the runtime of a project is opened. Anyone opens it and sees the
 * screens open to every role; runtime accounts sign in from the project's own
 * sign-in screen to see the screens of their role. Designer accounts never do.
 */
export interface RuntimeAccessInfo {
  projectId: string
  projectName: string
  /** Screen of the project's sign-in design; null when it has none. */
  loginScreenId: string | null
  allowRegister: boolean
  requireApproval: boolean
}

export interface RuntimeRoleSummary {
  id: string
  code: string
  name: string
  permissions: RuntimePermission[]
}

/** Runtime account: employee code (MSNV), department and workshop. */
export interface RuntimeUser {
  id: string
  employeeCode: string
  department: string | null
  workshop: string | null
  status: RuntimeUserStatus
  createdAt: string
  roleId: string
  /** Null when the active release (or, in the designer, the draft) has no such role. */
  role: RuntimeRoleSummary | null
}

export interface RuntimeAuthResponse {
  accessToken: string
  user: RuntimeUser
}

export interface RuntimeRegisterResponse {
  user: RuntimeUser
  pendingApproval: boolean
}

export interface RuntimeLoginPayload {
  employeeCode: string
  password: string
}

export interface RuntimeRegisterPayload extends RuntimeLoginPayload {
  department: string
  workshop: string
}

export interface RuntimeProjectState {
  id: string
  name: string
  status: ProjectStatusType
  publishedAt: string | null
  activePublicationId: string | null
}

/** Runtime accounts as listed inside the runtime (roles with `users.view`). */
export interface RuntimeAccountList {
  roles: Array<Pick<RuntimeRoleSummary, 'id' | 'code' | 'name'>>
  users: RuntimeUser[]
}

export interface RuntimeAccountUpdatePayload {
  roleId?: string
  status?: RuntimeUserStatus
  password?: string
}

/** Runtime roles and accounts managed from the designer (roles apply when published). */
export interface RuntimeRole extends RuntimeRoleSummary {
  projectId: string
  description: string | null
  startupScreenId: string | null
  isSystem: boolean
  sortOrder: number
  userCount: number
  createdAt: string
  updatedAt: string
}

export interface RuntimeSettings {
  /** Viewers who may not open a screen are sent to this screen (it must be open to every role). */
  loginScreenId: string | null
  allowRegister: boolean
  requireApproval: boolean
  defaultRoleId: string | null
  accessTokenTtlMinutes: number
  refreshTokenTtlDays: number
}

export type RuntimeSettingsPayload = Partial<RuntimeSettings>

export interface RuntimeRolePayload {
  code?: string
  name?: string
  description?: string | null
  permissions?: RuntimePermission[]
  startupScreenId?: string | null
  sortOrder?: number
}

export interface RuntimeUserCreatePayload {
  employeeCode: string
  password: string
  department?: string | null
  workshop?: string | null
  roleId: string
  status?: RuntimeUserStatus
}

export interface RuntimeUserUpdatePayload {
  department?: string | null
  workshop?: string | null
  roleId?: string
  status?: RuntimeUserStatus
  password?: string
}

/** Sign-in history of a runtime account. */
export interface RuntimeAuthEvent {
  id: string
  action: 'login' | 'login_failed' | 'register' | 'preview_login' | 'account_updated' | (string & {})
  ipAddress: string | null
  createdAt: string
}

/** Departments and workshops already used, suggested in the account forms. */
export interface RuntimeOrganization {
  departments: string[]
  workshops: string[]
}

/**
 * Who the designer preview runs as: the designer (everything), a viewer who is
 * not signed in, a runtime role, or a runtime test account (its role), always
 * on the draft design.
 */
export type RuntimePreviewViewer =
  | { kind: 'designer' }
  | { kind: 'anonymous' }
  | { kind: 'role'; roleId: string }
  | { kind: 'account'; user: RuntimeUser }

// Runtime SQLite database management per project

export interface RuntimeTableInfo {
  name: string
  rowCount: number
}

export interface RuntimeBackupInfo {
  fileName: string
  sizeBytes: number
  createdAt: string
}

export interface RuntimeDatabaseInfo {
  exists: boolean
  fileName: string
  sizeBytes: number
  walSizeBytes: number
  schemaVersion: number
  createdAt: string | null
  tables: RuntimeTableInfo[]
  backups: RuntimeBackupInfo[]
}

export interface RuntimeTableData {
  columns: string[]
  rows: unknown[][]
  total: number
}
