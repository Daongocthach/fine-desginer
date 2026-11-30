import type { User } from '@/types/user.types'

export interface LoginPayload {
  username: string
  password: string
  /** "Remember me": false = session ends when the browser closes (server default: true). */
  remember?: boolean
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

export interface DeleteAccountPayload {
  password: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}
