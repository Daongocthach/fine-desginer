import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { PERMISSIONS } from '@/features/auth/constants'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { router } from './router'
import { App } from './App'

vi.mock('@/common/components/ui/sonner', () => ({
  Toaster: vi.fn((props: Record<string, unknown>) => <div data-testid="mock-toaster" data-position={props.position} />),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))

// DesignerPage fetches the screen and its widgets itself; keep it loading instead of hitting the network.
vi.mock('@/features/screens/services', () => ({
  getScreen: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('@/features/widgets/services', () => ({
  listScreenWidgets: vi.fn(() => new Promise(() => undefined)),
}))

describe('App toast positioning', () => {
  beforeEach(() => {
    resetAuthStore()
    useAuthStore.getState().setSession({
      accessToken: 'test-token',
      user: {
        id: 'u1',
        username: 'designer_user',
        displayName: 'Designer User',
        role: 'ADMIN',
        permissions: [PERMISSIONS.designerAccess, PERMISSIONS.projectsCreate],
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    })
  })

  it('places toast at bottom-right on designer page and top-right elsewhere', async () => {
    const { getByTestId } = render(<App />)

    await act(async () => {
      await router.navigate('/projects')
    })
    expect(getByTestId('mock-toaster').getAttribute('data-position')).toBe('top-right')

    await act(async () => {
      await router.navigate('/designer/test-screen-123')
    })
    expect(getByTestId('mock-toaster').getAttribute('data-position')).toBe('bottom-right')

    await act(async () => {
      await router.navigate('/projects')
    })
    expect(getByTestId('mock-toaster').getAttribute('data-position')).toBe('top-right')
  })
})
