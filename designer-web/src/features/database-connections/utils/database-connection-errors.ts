import { TFunction } from 'i18next'
import { ApiError, extractErrorCode, getErrorMessage } from '@/services/api'
import { DatabaseTestErrorCode } from '../types'

export function databaseTestErrorKey(code?: DatabaseTestErrorCode | null): string {
  switch (code) {
    case 'INVALID_CONFIG':
    case 'AUTH_FAILED':
    case 'CONNECTION_REFUSED':
    case 'HOST_NOT_FOUND':
    case 'HOST_NOT_ALLOWED':
    case 'CONNECT_TIMEOUT':
    case 'DATABASE_NOT_FOUND':
    case 'TLS_ERROR':
    case 'TEST_TIMEOUT':
      return `databaseConnections.testErrors.${code}`
    case 'CONNECTION_FAILED':
    default:
      return 'databaseConnections.testErrors.CONNECTION_FAILED'
  }
}

export function getDatabaseConnectionErrorMessage(t: TFunction, error: unknown, fallbackKey: string): string {
  if (error instanceof ApiError) {
    const code = extractErrorCode(error)
    if (
      code &&
      [
        'PROJECT_NOT_FOUND',
        'DATABASE_CONNECTION_NOT_FOUND',
        'DATABASE_CONNECTION_NAME_TAKEN',
        'DATABASE_CREDENTIALS_UNREADABLE',
        'DATABASE_CREDENTIALS_KEY_MISSING',
        'DATABASE_PASSWORD_REQUIRED',
        'DATABASE_TEST_BUSY',
      ].includes(code)
    ) {
      return t(`databaseConnections.errors.${code}`)
    }
    if (error.status === 403) {
      return t('databaseConnections.errors.forbidden')
    }
    if (error.status === 429) {
      return t('databaseConnections.errors.rateLimited')
    }
  }

  return getErrorMessage(error, t(fallbackKey))
}
