import i18n from '@/i18n/config'
import type { AuthResponse } from '@/features/auth/types'
// Import the store module directly: the auth provider barrel imports this client.
import { useAuthStore } from '@/providers/auth/authStore'
import { ApiError, createCancelledSessionError, isAbortError, toApiError } from './api-error'

// Keep browser requests same-origin in development so the HttpOnly refresh
// cookie is not tied to a particular localhost/IP hostname. Vite proxies this
// path to the NestJS server; deployments should route /api the same way.
export const API_URL = import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL || '/api'

export interface RequestOptions extends Omit<RequestInit, 'method' | 'body'> {
  /** Set to false for requests that must not trigger a token refresh (e.g. logout). */
  allowRefresh?: boolean
}

let refreshSessionPromise: Promise<AuthResponse> | null = null
let sessionExpiredListener: (() => void) | null = null

/** Registers the callback run after a failed refresh ends the session. Returns an unsubscribe function. */
export function setSessionExpiredListener(listener: () => void): () => void {
  sessionExpiredListener = listener
  return () => {
    if (sessionExpiredListener === listener) sessionExpiredListener = null
  }
}

function isAuthPath(path: string) {
  return path.startsWith('/auth/')
}

function expireSession() {
  useAuthStore.getState().clearSession()
  sessionExpiredListener?.()
}

function waitForRefresh(promise: Promise<AuthResponse>, signal?: AbortSignal | null) {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(signal.reason ?? createCancelledSessionError())

  return new Promise<AuthResponse>((resolve, reject) => {
    const handleAbort = () => reject(signal.reason ?? createCancelledSessionError())
    signal.addEventListener('abort', handleAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', handleAbort))
  })
}

async function fetchApi(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, { ...init, credentials: 'include' })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError(i18n.t('errors.network'), { code: 'NETWORK_ERROR', cause: error })
  }
}

function send(path: string, options: RequestInit) {
  const token = useAuthStore.getState().accessToken
  const headers = new Headers(options.headers)
  if (options.body instanceof FormData) {
    headers.delete('Content-Type')
  } else if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetchApi(path, { ...options, headers })
}

/**
 * Rotates the refresh cookie and stores the new session. Concurrent callers
 * share one in-flight request; a result that arrives after the session changed
 * (logout, another login) is discarded instead of reviving the old session.
 */
export function refreshSession(signal?: AbortSignal | null): Promise<AuthResponse> {
  if (!refreshSessionPromise) {
    const sessionVersion = useAuthStore.getState().sessionVersion
    refreshSessionPromise = (async () => {
      const response = await fetchApi('/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!response.ok) throw await toApiError(response, i18n.t('errors.sessionExpired'))
      const session = (await response.json()) as AuthResponse
      if (!useAuthStore.getState().isCurrentVersion(sessionVersion)) throw createCancelledSessionError()
      useAuthStore.getState().setSession(session)
      return session
    })().finally(() => {
      refreshSessionPromise = null
    })
  }
  return waitForRefresh(refreshSessionPromise, signal)
}

/**
 * Retries a 401 once after refreshing the session. Aborted refreshes never end
 * the session; a failed one does, and only if no newer session replaced it.
 */
async function sendWithRefresh(path: string, options: RequestInit, requestVersion: number) {
  const response = await send(path, options)
  if (response.status !== 401 || isAuthPath(path)) return { response, requestVersion }

  try {
    await refreshSession(options.signal)
  } catch (error) {
    if (isAbortError(error)) throw error
    if (useAuthStore.getState().isCurrentVersion(requestVersion)) expireSession()
    throw new ApiError(i18n.t('errors.sessionExpired'), { status: 401, code: 'SESSION_EXPIRED', cause: error })
  }
  return { response: await send(path, options), requestVersion: useAuthStore.getState().sessionVersion }
}

/** Opens a streaming response (e.g. server-sent events) with the same auth handling as `httpClient`. */
export async function httpStream(path: string, options: RequestInit = {}): Promise<Response> {
  const { response } = await sendWithRefresh(path, options, useAuthStore.getState().sessionVersion)
  if (!response.ok) throw await toApiError(response, i18n.t('errors.network'))
  return response
}

/** Sends a request to the main API and returns the parsed JSON body (`null` for 204). */
export async function httpClient<T = unknown>(
  path: string,
  options: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const { accessToken, sessionVersion } = useAuthStore.getState()
  const hadSession = Boolean(accessToken)
  const result = allowRefresh
    ? await sendWithRefresh(path, options, sessionVersion)
    : { response: await send(path, options), requestVersion: sessionVersion }

  // A response that belongs to a session which has since ended must not reach the new session.
  if (hadSession && !useAuthStore.getState().isCurrentVersion(result.requestVersion)) {
    throw createCancelledSessionError()
  }
  if (!result.response.ok) throw await toApiError(result.response, i18n.t('errors.generic'))
  return (result.response.status === 204 ? null : result.response.json()) as Promise<T>
}

function serializeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined
  if (body instanceof FormData) return body
  return JSON.stringify(body)
}

function request<T>(method: string, path: string, body: unknown, { allowRefresh = true, ...init }: RequestOptions) {
  return httpClient<T>(path, { ...init, method, body: serializeBody(body) }, allowRefresh)
}

/** Typed helpers for the main API. Always pass the response type: `api.get<Project[]>('/projects')`. */
export const api = {
  get: <T>(path: string, options: RequestOptions = {}) => request<T>('GET', path, undefined, options),
  post: <T>(path: string, body?: unknown, options: RequestOptions = {}) => request<T>('POST', path, body, options),
  put: <T>(path: string, body?: unknown, options: RequestOptions = {}) => request<T>('PUT', path, body, options),
  patch: <T>(path: string, body?: unknown, options: RequestOptions = {}) => request<T>('PATCH', path, body, options),
  delete: <T>(path: string, options: RequestOptions = {}) => request<T>('DELETE', path, undefined, options),
}

type QueryValue = string | number | boolean | null | undefined

/** Appends the defined, non-empty and non-false parameters to `path`. */
export function withQuery(path: string, params: Record<string, QueryValue>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    query.set(key, String(value))
  }
  const suffix = query.toString()
  return suffix ? `${path}?${suffix}` : path
}

type AssetUrlRewriter = (path: string) => string | undefined

let assetUrlRewriter: AssetUrlRewriter | null = null

/**
 * Lets the Runtime build load the media of its own release (`/runtime-releases/...`)
 * instead of `/uploads/...`, so a tab never mixes files of two releases.
 */
export function setAssetUrlRewriter(rewriter: AssetUrlRewriter | null) {
  assetUrlRewriter = rewriter
}

/** Absolute URL for a server asset path such as `/uploads/...`; external, blob and data URLs are kept. */
export function resolveApiAssetUrl(path?: string | null, projectId?: string): string | undefined {
  if (!path) return undefined
  if (/^(https?:|blob:|data:)/i.test(path)) return path
  const rewritten = assetUrlRewriter?.(path)
  if (rewritten) return new URL(rewritten, window.location.origin).toString()
  const assetId = /^asset:([\w-]+)$/.exec(path)?.[1]
  if (assetId && projectId) {
    path = `/uploads/projects/${projectId}/assets/${assetId}.webp`
    const releasePath = assetUrlRewriter?.(path)
    if (releasePath) return new URL(releasePath, window.location.origin).toString()
  }
  return new URL(path, new URL(API_URL, window.location.origin).origin).toString()
}
