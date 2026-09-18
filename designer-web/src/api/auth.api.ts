import { httpClient } from './http-client'
import type { AuthResponse, LoginPayload, RegisterPayload } from '../features/auth/auth.types'
import type { User } from '../types/user.types'

export const authApi = {
  login: (payload: LoginPayload) =>
    httpClient<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload: RegisterPayload) =>
    httpClient<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  refresh: () => httpClient<AuthResponse>('/auth/refresh', { method: 'POST' }, false),
  logout: () => httpClient<void>('/auth/logout', { method: 'POST' }, false),
  me: () => httpClient<User>('/auth/me'),
  updateProfile: (payload: Pick<User, 'displayName' | 'email'>) =>
    httpClient<User>('/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    httpClient<void>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
}
