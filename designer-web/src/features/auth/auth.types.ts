import type { User } from '../../types/user.types'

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

export interface AuthContextValue {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => Promise<void>
  updateUser: (updates: Pick<User, 'displayName'>) => Promise<User>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}
