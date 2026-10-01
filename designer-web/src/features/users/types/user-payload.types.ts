import type { UserRole, UserStatus } from '@/types/user.types'

export interface CreateUserPayload {
  username: string
  password: string
  displayName: string
  role: UserRole
  status?: UserStatus
}

/** Omitted fields keep their value; an omitted password is not changed. */
export interface UpdateUserPayload {
  username?: string
  password?: string
  displayName?: string
  role?: UserRole
  status?: UserStatus
}
