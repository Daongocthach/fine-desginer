export type UserRole = 'ADMIN' | 'ENGINEER' | 'OPERATOR' | 'VIEWER'
export type UserStatus = 'ACTIVE' | 'INACTIVE'

export interface User {
  id: string
  email: string
  displayName: string
  role: UserRole
  status: UserStatus
  createdAt: string
  updatedAt: string
}

export interface CreateUserPayload {
  email: string
  password: string
  displayName: string
  role: UserRole
  status?: UserStatus
}

export interface UpdateUserPayload {
  email?: string
  password?: string
  displayName?: string
  role?: UserRole
  status?: UserStatus
}
