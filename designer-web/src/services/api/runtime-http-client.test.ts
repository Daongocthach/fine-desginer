import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { runtimeRequest } from './runtime-http-client'

const PROJECT = 'p-1'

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

describe('runtimeRequest', () => {
  it('never sends the designer token and makes public unauthenticated requests', async () => {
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

    const result = await runtimeRequest(PROJECT, '/publication')

    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/p-1/publication', expect.anything())
    expect(bearerOf(fetchMock.mock.calls[0][1])).toBeNull()
    expect(result).toEqual({ ok: true })
  })

  it('handles post requests with json body', async () => {
    fetchMock.mockResolvedValue(json({ saved: true }))

    const result = await runtimeRequest(PROJECT, '/tag-values', {
      method: 'POST',
      body: { tagIds: ['t1'] },
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/runtime/p-1/tag-values',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ tagIds: ['t1'] }),
      }),
    )
    expect(result).toEqual({ saved: true })
  })

  it('throws on non-ok responses', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Not found' }, 404))
    await expect(runtimeRequest(PROJECT, '/publication')).rejects.toThrow()
  })
})
