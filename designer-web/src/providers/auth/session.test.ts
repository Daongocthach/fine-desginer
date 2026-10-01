import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthResponse } from '@/features/auth/types'
import { queryClient } from '@/providers/query/queryClient'
import { resetAuthStore, useAuthStore } from './authStore'
import { endSession, establishSession } from './session'

const session = {
  accessToken: 'token-1',
  user: { id: 'u1', username: 'admin', displayName: 'Admin', role: 'ADMIN', status: 'ACTIVE', permissions: [] },
} as unknown as AuthResponse

describe('session cache', () => {
  afterEach(() => {
    queryClient.clear()
    resetAuthStore()
  })

  it('drops the cached data of the previous user on logout, even when the request fails', async () => {
    await establishSession(async () => session)
    queryClient.setQueryData(['projects', 'list'], [{ id: 'p1' }])

    await expect(endSession(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline')

    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
    expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, status: 'unauthenticated' })
  })

  it('starts a new login with an empty cache', async () => {
    queryClient.setQueryData(['projects', 'list'], [{ id: 'other-user-project' }])
    const request = vi.fn(async () => {
      // The previous user's data is gone before the new session exists.
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
      return session
    })

    await establishSession(request)

    expect(request).toHaveBeenCalledOnce()
    expect(useAuthStore.getState().user?.id).toBe('u1')
  })
})
