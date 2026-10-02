import type { ProjectStatusType } from '@/features/projects/types'

/**
 * How the runtime of a project is opened:
 * - `DESIGNER`: designer accounts with project access (default).
 * - `PROJECT`: runtime accounts of the project only.
 * - `PUBLIC`: anyone; signing in with a runtime account shows role-restricted widgets.
 */
export type RuntimeAuthMode = 'DESIGNER' | 'PROJECT' | 'PUBLIC'

export type RuntimeUserStatus = 'PENDING' | 'ACTIVE' | 'DISABLED'

/** Which credentials the runtime page sends. */
export type RuntimeCredential = 'designer' | 'runtime'

export interface RuntimeAccessInfo {
  projectId: string
  mode: RuntimeAuthMode
  allowRegister: boolean
  /** Null in DESIGNER mode. */
  projectName: string | null
}

export interface RuntimeRoleSummary {
  id: string
  code: string
  name: string
  canWrite: boolean
}

export interface RuntimeUser {
  id: string
  projectId: string
  username: string
  displayName: string | null
  status: RuntimeUserStatus
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
  role: RuntimeRoleSummary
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
  username: string
  password: string
}

export interface RuntimeRegisterPayload extends RuntimeLoginPayload {
  displayName: string
}

export interface RuntimeProjectState {
  id: string
  name: string
  status: ProjectStatusType
  publishedAt: string | null
  activePublicationId: string | null
}

/** Runtime roles and accounts managed from the designer. */
export interface RuntimeRole extends RuntimeRoleSummary {
  projectId: string
  description: string | null
  sortOrder: number
  userCount: number
  createdAt: string
  updatedAt: string
}

export interface RuntimeSettings {
  mode: RuntimeAuthMode
  allowRegister: boolean
  defaultRoleId: string | null
}

export type RuntimeSettingsPayload = Partial<RuntimeSettings>

export interface RuntimeRolePayload {
  code?: string
  name?: string
  description?: string | null
  canWrite?: boolean
  sortOrder?: number
}

export interface RuntimeUserCreatePayload {
  username: string
  password: string
  displayName?: string
  roleId: string
  status?: RuntimeUserStatus
}

export interface RuntimeUserUpdatePayload {
  displayName?: string | null
  roleId?: string
  status?: RuntimeUserStatus
  password?: string
}
