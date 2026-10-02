import type { TFunction } from 'i18next'
import { ApiError, getErrorMessage } from '@/services/api'

/** Translated message of a runtime login/register failure. */
export function runtimeAuthErrorMessage(error: unknown, t: TFunction, action: 'login' | 'register'): string {
  if (error instanceof ApiError) {
    if (action === 'login' && error.status === 401) return t('runtime.auth.invalidCredentials')
    // The server only says why after the password matched.
    if (action === 'login' && error.status === 403)
      return /approval/i.test(error.message) ? t('runtime.auth.pendingApproval') : t('runtime.auth.accountDisabled')
    if (action === 'register' && error.status === 409) return t('runtime.auth.usernameTaken')
    if (action === 'register' && error.status === 403) return t('runtime.auth.registrationDisabled')
  }
  return getErrorMessage(error, t(action === 'login' ? 'runtime.auth.loginFailed' : 'runtime.auth.registerFailed'))
}

/** Query key part identifying the session runtime data was read for. */
export function runtimeViewerKey(credential: 'designer' | 'runtime', userId: string | null | undefined): string {
  if (credential === 'designer') return 'designer'
  return userId ? `runtime:${userId}` : 'anonymous'
}
