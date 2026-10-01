import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { endSession, establishSession } from '@/providers/auth/session'
import { deferred } from '@/test/render'
import type { User } from '@/types/user.types'
import { httpClient, refreshSession, setSessionExpiredListener } from './http-client'

const user: User = {
  id: 'u-1',
  username: 'engineer',
  displayName: 'Plant Engineer',
  role: 'ENGINEER',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function bearerOf(init?: RequestInit) {
  return new Headers(init?.headers).get('Authorization')
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  resetAuthStore()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('token refresh', () => {
  it('shares one refresh between concurrent 401 responses and retries both with the new token', async () => {
    useAuthStore.getState().setSession({ accessToken: 'expired', user })
    const refresh = deferred<Response>()
    fetchMock.mockImplementation((input, init) => {
      const url = String(input)
      if (url === '/api/auth/refresh') return refresh.promise
      return Promise.resolve(bearerOf(init) === 'Bearer fresh' ? json({ url }) : json({ message: 'Unauthorized' }, 401))
    })

    const first = httpClient<{ url: string }>('/projects')
    const second = httpClient<{ url: string }>('/screens')
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1))
    refresh.resolve(json({ accessToken: 'fresh', user }))

    await expect(first).resolves.toEqual({ url: '/api/projects' })
    await expect(second).resolves.toEqual({ url: '/api/screens' })
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
    expect(useAuthStore.getState().accessToken).toBe('fresh')
  })

  it('ends the session once when the refresh cookie is no longer valid', async () => {
    useAuthStore.getState().setSession({ accessToken: 'expired', user })
    const onExpired = vi.fn()
    const unsubscribe = setSessionExpiredListener(onExpired)
    fetchMock.mockImplementation((input) =>
      Promise.resolve(
        String(input) === '/api/auth/refresh' ? json({ message: 'Invalid refresh token' }, 401) : json({}, 401),
      ),
    )

    await expect(httpClient('/projects')).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' })
    expect(useAuthStore.getState()).toMatchObject({ accessToken: null, user: null, status: 'unauthenticated' })
    expect(onExpired).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('does not end the session when the caller aborts while waiting for the refresh', async () => {
    useAuthStore.getState().setSession({ accessToken: 'expired', user })
    const onExpired = vi.fn()
    const unsubscribe = setSessionExpiredListener(onExpired)
    const refresh = deferred<Response>()
    fetchMock.mockImplementation((input) =>
      String(input) === '/api/auth/refresh' ? refresh.promise : Promise.resolve(json({}, 401)),
    )
    const controller = new AbortController()

    const request = httpClient('/projects', { signal: controller.signal })
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    controller.abort()

    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
    expect(onExpired).not.toHaveBeenCalled()
    expect(useAuthStore.getState().accessToken).toBe('expired')
    refresh.resolve(json({ accessToken: 'fresh', user }))
    unsubscribe()
  })

  it('never revives a session that was logged out while the refresh was running', async () => {
    useAuthStore.getState().setSession({ accessToken: 'old', user })
    const refresh = deferred<Response>()
    fetchMock.mockImplementation((input) => {
      const url = String(input)
      if (url === '/api/auth/refresh') return refresh.promise
      return Promise.resolve(url === '/api/auth/logout' ? new Response(null, { status: 204 }) : json({}, 401))
    })

    const pending = refreshSession()
    await endSession(() => httpClient('/auth/logout', { method: 'POST' }, false))
    refresh.resolve(json({ accessToken: 'revived', user }))

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(useAuthStore.getState()).toMatchObject({ accessToken: null, user: null, status: 'unauthenticated' })
  })
})

describe('session boundaries', () => {
  it('discards a response that arrives after logout', async () => {
    useAuthStore.getState().setSession({ accessToken: 'token-a', user })
    const response = deferred<Response>()
    fetchMock.mockImplementation((input) =>
      String(input) === '/api/auth/logout' ? Promise.resolve(new Response(null, { status: 204 })) : response.promise,
    )

    const request = httpClient<{ secret: string }>('/projects')
    await endSession(() => httpClient('/auth/logout', { method: 'POST' }, false))
    response.resolve(json({ secret: 'belongs to the previous user' }))

    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
    expect(useAuthStore.getState().user).toBeNull()
  })

  it('sends the logout request without the ended bearer token', async () => {
    useAuthStore.getState().setSession({ accessToken: 'token-a', user })
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await endSession(() => httpClient('/auth/logout', { method: 'POST' }, false))

    expect(bearerOf(fetchMock.mock.calls[0]?.[1])).toBeNull()
  })

  it('rejects a login response when another session change started meanwhile', async () => {
    const login = deferred<{ accessToken: string; user: User }>()
    const signIn = establishSession(() => login.promise)
    await Promise.resolve()

    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    const logout = endSession(() => Promise.resolve())
    login.resolve({ accessToken: 'late', user })

    await expect(signIn).rejects.toMatchObject({ name: 'AbortError' })
    await logout
    expect(useAuthStore.getState()).toMatchObject({ accessToken: null, status: 'unauthenticated' })
  })

  it('keeps the access token in memory only', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    await establishSession(() => Promise.resolve({ accessToken: 'in-memory', user }))

    expect(useAuthStore.getState()).toMatchObject({ accessToken: 'in-memory', status: 'authenticated' })
    expect(setItem.mock.calls.some((call) => call.join(' ').includes('in-memory'))).toBe(false)
  })
})
