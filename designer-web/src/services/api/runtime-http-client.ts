import i18n from '@/i18n/config'
// Store module directly (not the feature barrel), like http-client does for the auth store.
import { runtimeAccessToken, useRuntimeSessionStore } from '@/features/runtime/stores/runtime-session.store'
import type { RuntimeAuthResponse } from '@/features/runtime/types/runtime.types'
import { ApiError, createCancelledSessionError, isAbortError, toApiError } from './api-error'
import { API_URL } from './http-client'

/**
 * Client of the runtime API (`/runtime/:projectId/...`): the project's runtime
 * session from `useRuntimeSessionStore`, or no token at all (PUBLIC projects).
 * A 401 refreshes the runtime session once; a failed refresh ends it. The
 * designer session is never sent: the runtime has its own accounts.
 */
export interface RuntimeRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: unknown
  signal?: AbortSignal
}

const refreshPromises = new Map<string, Promise<RuntimeAuthResponse>>()

export function runtimePath(projectId: string, path = '') {
  return `/runtime/${encodeURIComponent(projectId)}${path}`
}

async function fetchRuntime(projectId: string, path: string, init: RequestInit, token: string | null) {
  const headers = new Headers(init.headers)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  try {
    return await fetch(`${API_URL}${runtimePath(projectId, path)}`, { ...init, headers, credentials: 'include' })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError(i18n.t('errors.network'), { code: 'NETWORK_ERROR', cause: error })
  }
}

/**
 * Exchanges the project's refresh cookie for a new runtime session. Concurrent
 * callers share one request; a result for a session that changed meanwhile is
 * discarded.
 */
export function refreshRuntimeSession(projectId: string): Promise<RuntimeAuthResponse> {
  const pending = refreshPromises.get(projectId)
  if (pending) return pending
  const version = useRuntimeSessionStore.getState().version
  const promise = (async () => {
    const response = await fetchRuntime(projectId, '/auth/refresh', { method: 'POST' }, null)
    if (!response.ok) throw await toApiError(response, i18n.t('errors.sessionExpired'))
    const session = (await response.json()) as RuntimeAuthResponse
    const store = useRuntimeSessionStore.getState()
    if (!store.isCurrent(version)) throw createCancelledSessionError()
    store.setSession(projectId, session)
    return session
  })().finally(() => refreshPromises.delete(projectId))
  refreshPromises.set(projectId, promise)
  return promise
}

export async function runtimeRequest<T>(
  projectId: string,
  path: string,
  { method = 'GET', body, signal }: RuntimeRequestOptions = {},
): Promise<T> {
  const init: RequestInit = { method, signal, body: body === undefined ? undefined : JSON.stringify(body) }
  const token = runtimeAccessToken(projectId)
  const version = useRuntimeSessionStore.getState().version
  let response = await fetchRuntime(projectId, path, init, token)
  if (response.status === 401 && token) {
    try {
      const session = await refreshRuntimeSession(projectId)
      response = await fetchRuntime(projectId, path, init, session.accessToken)
    } catch (error) {
      if (isAbortError(error)) throw error
      if (useRuntimeSessionStore.getState().isCurrent(version))
        useRuntimeSessionStore.getState().clearSession(projectId)
      throw new ApiError(i18n.t('errors.sessionExpired'), { status: 401, code: 'SESSION_EXPIRED', cause: error })
    }
  }
  if (!response.ok) {
    const error = await toApiError(response, i18n.t('errors.generic'))
    if (response.status === 401) throw new ApiError(error.message, { status: 401, code: 'RUNTIME_LOGIN_REQUIRED' })
    throw error
  }
  return (response.status === 204 ? null : response.json()) as Promise<T>
}

/** Login, register and logout: no token, the refresh cookie is set or cleared by the server. */
export async function runtimeAuthRequest<T>(projectId: string, path: string, body?: unknown): Promise<T> {
  const response = await fetchRuntime(
    projectId,
    path,
    { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) },
    null,
  )
  if (!response.ok) throw await toApiError(response, i18n.t('errors.generic'))
  return (response.status === 204 ? null : response.json()) as Promise<T>
}
