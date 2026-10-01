import i18n from '@/i18n/config'
import type { AuthResponse } from '@/features/auth/types'
import { clearSessionQueryCache } from '@/providers/query/queryClient'
import { refreshSession } from '@/services/api'
import type { User } from '@/types/user.types'
import { useAuthStore } from './authStore'

/**
 * Exchanges the refresh cookie for a session once per app load. It is not
 * aborted on unmount: the server rotates the refresh token, and dropping the
 * first attempt of React StrictMode's double mount could invalidate it.
 */
export async function restoreSession(): Promise<void> {
  const version = useAuthStore.getState().beginRestore()
  if (version === null) return
  try {
    await refreshSession()
  } catch {
    // A login or logout that started meanwhile owns the session state now.
    if (useAuthStore.getState().isCurrentVersion(version)) useAuthStore.getState().clearSession()
  }
}

/**
 * Replaces the current session with the one returned by `request` (login or
 * registration). The previous session's cache is cleared first; a response that
 * arrives after another transition started is rejected with an AbortError.
 */
export async function establishSession(request: () => Promise<AuthResponse>): Promise<User> {
  const version = useAuthStore.getState().beginTransition()
  try {
    await clearSessionQueryCache()
    const session = await request()
    if (!useAuthStore.getState().isCurrentVersion(version)) {
      throw new DOMException(i18n.t('errors.sessionSuperseded'), 'AbortError')
    }
    useAuthStore.getState().setSession(session)
    return session.user
  } catch (error) {
    if (useAuthStore.getState().isCurrentVersion(version)) useAuthStore.getState().clearSession()
    throw error
  }
}

/** Ends the session locally even when the logout request fails, and drops every cached query. */
export async function endSession(request: () => Promise<unknown>): Promise<void> {
  useAuthStore.getState().beginTransition()
  try {
    await clearSessionQueryCache()
    await request()
  } finally {
    useAuthStore.getState().clearSession()
    await clearSessionQueryCache()
  }
}
