import type { User } from '@/types/user.types'

export interface LoginPayload {
  username: string
  password: string
}

export interface RegisterPayload {
  username: string
  password: string
  displayName: string
}

export interface AuthResponse {
  accessToken: string
  user: User
}

export type UpdateProfilePayload = Pick<User, 'displayName'>

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}
