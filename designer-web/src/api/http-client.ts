import type { AuthResponse } from '../features/auth/auth.types'
import { authStore } from '../features/auth/auth.store'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
let refreshPromise: Promise<string | null> | null = null

async function request(path: string, options: RequestInit) {
  const token = authStore.token
  return fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) return null
        const session = (await response.json()) as AuthResponse
        authStore.setSession(session)
        return session.accessToken
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

export async function httpClient<T = unknown>(
  path: string,
  options: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  let response = await request(path, options)

  if (response.status === 401 && allowRefresh && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken()
    if (refreshed) response = await request(path, options)
    else {
      authStore.clearSession()
      window.dispatchEvent(new Event('auth:expired'))
    }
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
