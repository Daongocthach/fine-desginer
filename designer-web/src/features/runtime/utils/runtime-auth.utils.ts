import type { TFunction } from 'i18next'
import { ApiError, getErrorMessage } from '@/services/api'
import type { RuntimePermission } from '../types/runtime.types'

/** Translated message of a runtime login/register failure. */
export function runtimeAuthErrorMessage(error: unknown, t: TFunction, action: 'login' | 'register'): string {
  if (error instanceof ApiError) {
    if (action === 'login' && error.status === 401)
      return /too many/i.test(error.message) ? t('runtime.auth.tooManyAttempts') : t('runtime.auth.invalidCredentials')
    // The server only says why after the password matched.
    if (action === 'login' && error.status === 403)
      return /approval/i.test(error.message) ? t('runtime.auth.pendingApproval') : t('runtime.auth.accountLocked')
    if (action === 'register' && error.status === 409) return t('runtime.auth.employeeCodeTaken')
    if (action === 'register' && error.status === 403) return t('runtime.auth.registrationDisabled')
  }
  return getErrorMessage(error, t(action === 'login' ? 'runtime.auth.loginFailed' : 'runtime.auth.registerFailed'))
}

/** Query key part identifying the session runtime data was read for. */
export function runtimeViewerKey(userId: string | null | undefined): string {
  return userId ? `runtime:${userId}` : 'anonymous'
}

/** Whether the runtime role may see (`users.view`) or manage (`users.manage`) runtime accounts. */
export function canSeeAccounts(permissions: readonly RuntimePermission[] | undefined): boolean {
  return Boolean(permissions?.some((code) => code === 'users.view' || code === 'users.manage'))
}
