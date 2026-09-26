import type { AuthResponse } from '../features/auth/auth.types'
import { authStore } from '../features/auth/auth.store'

// Keep browser requests same-origin in development so the HttpOnly refresh
// cookie is not tied to a particular localhost/IP hostname. Vite proxies this
// path to the NestJS server; deployments should route /api the same way.
const API_URL = import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL || '/api'
let refreshSessionPromise: Promise<AuthResponse> | null = null

function createCancelledSessionError() {
  return new DOMException('Yêu cầu thuộc phiên đăng nhập cũ đã bị hủy', 'AbortError')
}

function waitForRefresh(promise: Promise<AuthResponse>, signal?: AbortSignal) {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(signal.reason ?? createCancelledSessionError())

  return new Promise<AuthResponse>((resolve, reject) => {
    const handleAbort = () => reject(signal.reason ?? createCancelledSessionError())
    signal.addEventListener('abort', handleAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', handleAbort))
  })
}

async function request(path: string, options: RequestInit) {
  const token = authStore.token
  const headers = new Headers(options.headers)
  if (options.body instanceof FormData) {
    headers.delete('Content-Type')
  } else if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  return fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  })
}

export async function httpStream(path: string, options: RequestInit = {}): Promise<Response> {
  let response = await request(path, options)
  if (response.status === 401 && !path.startsWith('/auth/')) {
    try {
      await refreshSession(options.signal)
      response = await request(path, options)
    } catch {
      authStore.clearSession()
      window.dispatchEvent(new Event('auth:expired'))
    }
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Không thể kết nối máy chủ' }))
    throw new Error(typeof error?.message === 'string' ? error.message : 'Không thể kết nối máy chủ')
  }
  return response
}

export function resolveApiAssetUrl(path?: string | null): string | undefined {
  if (!path) return undefined
  if (/^(https?:|blob:|data:)/i.test(path)) return path
  return new URL(path, new URL(API_URL, window.location.origin).origin).toString()
}

export async function refreshSession(signal?: AbortSignal): Promise<AuthResponse> {
  if (!refreshSessionPromise) {
    const sessionVersion = authStore.version
    refreshSessionPromise = (async () => {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Phiên đăng nhập đã hết hạn' }))
        const rawMessage = error?.message
        const message =
          typeof rawMessage === 'string'
            ? rawMessage
            : Array.isArray(rawMessage?.message)
              ? rawMessage.message.join(', ')
              : typeof rawMessage?.message === 'string'
                ? rawMessage.message
                : 'Phiên đăng nhập đã hết hạn'
        throw new Error(message)
      }
      const session = (await response.json()) as AuthResponse
      if (!authStore.isCurrentVersion(sessionVersion)) throw createCancelledSessionError()
      authStore.setSession(session)
      return session
    })().finally(() => {
      refreshSessionPromise = null
    })
  }
  return waitForRefresh(refreshSessionPromise, signal)
}

export async function httpClient<T = unknown>(
  path: string,
  options: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  let requestVersion = authStore.version
  const hadSession = Boolean(authStore.token)
  let response = await request(path, options)

  if (response.status === 401 && allowRefresh && !path.startsWith('/auth/')) {
    try {
      const session = await refreshSession(options.signal)
      if (session) {
        requestVersion = authStore.version
        response = await request(path, options)
      }
    } catch {
      authStore.clearSession()
      window.dispatchEvent(new Event('auth:expired'))
    }
  }

  if (hadSession && !authStore.isCurrentVersion(requestVersion)) {
    throw createCancelledSessionError()
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Có lỗi xảy ra' }))
    const rawMessage = error?.message
    const message =
      typeof rawMessage === 'string'
        ? rawMessage
        : Array.isArray(rawMessage?.message)
          ? rawMessage.message.join(', ')
          : typeof rawMessage?.message === 'string'
            ? rawMessage.message
            : 'Không thể kết nối máy chủ'
    throw new Error(message)
  }

  return (response.status === 204 ? null : response.json()) as Promise<T>
}

export function createCrudApi(resource: string) {
  return {
    list: () => httpClient(resource),
    get: (id) => httpClient(`${resource}/${id}`),
    create: (payload) => httpClient(resource, { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => httpClient(`${resource}/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id) => httpClient(`${resource}/${id}`, { method: 'DELETE' }),
  }
}
