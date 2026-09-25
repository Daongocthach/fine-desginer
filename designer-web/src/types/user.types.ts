export type UserRole = string
export type UserStatus = 'ACTIVE' | 'INACTIVE'

export interface User {
  id: string
  username: string
  displayName: string
  role: UserRole
  permissions?: string[]
  status: UserStatus
  createdAt: string
  updatedAt: string
}

export interface CreateUserPayload {
  username: string
  password: string
  displayName: string
  role: UserRole
  status?: UserStatus
}

export interface UpdateUserPayload {
  username?: string
  password?: string
  displayName?: string
  role?: UserRole
  status?: UserStatus
}
