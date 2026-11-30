import { api } from '@/services/api'
import type { User } from '@/types/user.types'
import type {
  AuthResponse,
  ChangePasswordPayload,
  DeleteAccountPayload,
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
} from '../types'

export function login(payload: LoginPayload) {
  return api.post<AuthResponse>('/auth/login', payload)
}

export function register(payload: RegisterPayload) {
  return api.post<AuthResponse>('/auth/register', payload)
}

/** Revokes the refresh cookie. Never refreshes: the session is already being ended. */
export function logout() {
  return api.post<null>('/auth/logout', undefined, { allowRefresh: false })
}

export function updateProfile(payload: UpdateProfilePayload) {
  return api.patch<User>('/auth/me', payload)
}

export function changePassword(payload: ChangePasswordPayload) {
  return api.patch<null>('/auth/password', payload)
}

/** Deletes the signed-in account (password confirmed). The server also clears the refresh cookie. */
export function deleteAccount(payload: DeleteAccountPayload) {
  return api.post<null>('/auth/delete-account', payload)
}

/** Sign-in options of the server (self-registration on or off). */
export function getAuthOptions(signal?: AbortSignal) {
  return api.get<{ allowRegistration: boolean }>('/auth/options', { signal })
}
