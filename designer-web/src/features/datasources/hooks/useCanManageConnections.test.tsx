import { afterEach, describe, expect, it, vi } from 'vitest'
import { projectKeys } from '@/features/projects/projects.keys'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { createTestQueryClient, renderHookWithProviders } from '@/test/render'
import { useCanManageConnections } from './useCanManageConnections'

vi.mock('@/features/projects/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/projects/services')>()),
  getProject: vi.fn(() => new Promise(() => {})),
}))

function render(role: string, accessPermission: string) {
  useAuthStore
    .getState()
    .setSession({ accessToken: 't', user: { id: 'u1', username: 'eng', role, permissions: [] } } as never)
  const queryClient = createTestQueryClient()
  queryClient.setQueryData(projectKeys.detail('p1'), { id: 'p1', accessPermission })
  return renderHookWithProviders(() => useCanManageConnections('p1'), { queryClient }).result.current
}

describe('useCanManageConnections', () => {
  afterEach(() => resetAuthStore())

  it('follows the project permission, not a system permission', () => {
    expect(render('ENGINEER', 'EDIT')).toBe(true)
    expect(render('ENGINEER', 'ADMIN')).toBe(true)
    expect(render('ENGINEER', 'VIEW')).toBe(false)
  })

  it('keeps OPERATOR accounts read-only even as project owner', () => {
    expect(render('OPERATOR', 'ADMIN')).toBe(false)
  })
})
