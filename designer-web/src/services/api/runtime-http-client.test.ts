import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetRuntimeSessionStore, useRuntimeSessionStore } from '@/features/runtime/stores/runtime-session.store'
import type { RuntimeUser } from '@/features/runtime/types/runtime.types'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { runtimeRequest } from './runtime-http-client'

const PROJECT = 'p-1'
const user: RuntimeUser = {
  id: 'r-1',
  employeeCode: 'NV001',
  department: 'Sản xuất',
  workshop: 'Xưởng 1',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  roleId: 'role-op',
  role: { id: 'role-op', code: 'OPERATOR', name: 'Operator', permissions: ['tags.write'] },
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
  resetRuntimeSessionStore()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('runtimeRequest', () => {
  it('never sends the designer token', async () => {
    useAuthStore.getState().setSession({
      accessToken: 'designer-token',
      user: {
        id: 'u-1',
        username: 'engineer',
        displayName: 'Engineer',
        role: 'ENGINEER',
        status: 'ACTIVE',
        createdAt: '',
        updatedAt: '',
      },
    })
    fetchMock.mockResolvedValue(json({ ok: true }))

    await runtimeRequest(PROJECT, '/publication')

    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/p-1/publication', expect.anything())
    expect(bearerOf(fetchMock.mock.calls[0][1])).toBeNull()
  })

  it('refreshes an expired runtime session once and retries with the new token', async () => {
    useRuntimeSessionStore.getState().setSession(PROJECT, { accessToken: 'expired', user })
    fetchMock.mockImplementation((input, init) => {
      const url = String(input)
      if (url === '/api/runtime/p-1/auth/refresh') return Promise.resolve(json({ accessToken: 'fresh', user }))
      return Promise.resolve(bearerOf(init) === 'Bearer fresh' ? json({ ok: true }) : json({ message: 'x' }, 401))
    })

    await expect(runtimeRequest(PROJECT, '/state')).resolves.toEqual({ ok: true })
    expect(useRuntimeSessionStore.getState().accessToken).toBe('fresh')
  })

  it('ends the runtime session when the refresh fails', async () => {
    useRuntimeSessionStore.getState().setSession(PROJECT, { accessToken: 'expired', user })
    fetchMock.mockResolvedValue(json({ message: 'Unauthorized' }, 401))

    await expect(runtimeRequest(PROJECT, '/state')).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
    })
    expect(useRuntimeSessionStore.getState()).toMatchObject({ status: 'unauthenticated', accessToken: null })
  })

  it('reports a missing sign-in as RUNTIME_LOGIN_REQUIRED', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Runtime login required' }, 401))
    await expect(runtimeRequest(PROJECT, '/publication')).rejects.toMatchObject({
      status: 401,
      code: 'RUNTIME_LOGIN_REQUIRED',
    })
  })
})
