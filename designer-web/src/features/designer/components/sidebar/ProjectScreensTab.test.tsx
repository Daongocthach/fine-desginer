import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { Screen } from '@/features/screens/types'
import { DesignerProvider } from '../../stores/designer.store'
import { ProjectScreensTab } from './ProjectScreensTab'

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  useNavigate: () => mockNavigate,
}))

const screens: Screen[] = [
  {
    id: 's1',
    projectId: 'p1',
    name: 'Overview',
    type: 'PAGE',
    width: 1920,
    height: 1080,
    isStartup: true,
    sortOrder: 0,
    groupId: null,
    createdAt: '2026-01-01T00:00:00Z',
  } as Screen,
  {
    id: 's2',
    projectId: 'p1',
    name: 'Alarms',
    type: 'PAGE',
    width: 1920,
    height: 1080,
    isStartup: false,
    sortOrder: 0,
    groupId: null,
    createdAt: '2026-01-01T00:00:00Z',
  } as Screen,
  {
    id: 's3',
    projectId: 'p1',
    name: 'Diagnostics',
    type: 'PAGE',
    width: 1920,
    height: 1080,
    isStartup: false,
    sortOrder: 0,
    groupId: null,
    createdAt: '2026-01-01T00:00:00Z',
  } as Screen,
]

describe('ProjectScreensTab', () => {
  it('renders screens list and navigates on click without re-navigating to current screen', () => {
    mockNavigate.mockClear()
    const { rerender } = renderWithProviders(
      <DesignerProvider initial={{}}>
        <ProjectScreensTab
          projectId="p1"
          currentScreenId="s1"
          screens={screens}
          onRefresh={vi.fn()}
          onOpenCreateModal={vi.fn()}
          onOpenEditModal={vi.fn()}
        />
      </DesignerProvider>,
    )

    expect(screen.getByText('Overview')).toBeInTheDocument()
    expect(screen.getByText('Alarms')).toBeInTheDocument()

    // Clicking current screen should not navigate
    fireEvent.click(screen.getByText('Overview'))
    expect(mockNavigate).not.toHaveBeenCalled()

    // Clicking another screen navigates
    fireEvent.click(screen.getByText('Alarms'))
    expect(mockNavigate).toHaveBeenCalledWith('/designer/s2')

    // Simulate scroll and remounting with new screen
    const container = screen.getByText('Overview').closest('.overflow-y-auto')!
    Object.defineProperty(container, 'scrollTop', { value: 150, writable: true })
    fireEvent.scroll(container)

    rerender(
      <DesignerProvider initial={{}}>
        <ProjectScreensTab
          projectId="p1"
          currentScreenId="s2"
          screens={screens}
          onRefresh={vi.fn()}
          onOpenCreateModal={vi.fn()}
          onOpenEditModal={vi.fn()}
        />
      </DesignerProvider>,
    )

    expect(container.scrollTop).toBe(150)
  })

  it('overlays row action buttons without reserving inline width from the screen label', () => {
    renderWithProviders(
      <DesignerProvider initial={{}}>
        <ProjectScreensTab
          projectId="p1"
          currentScreenId="s1"
          screens={screens}
          onRefresh={vi.fn()}
          onOpenCreateModal={vi.fn()}
          onOpenEditModal={vi.fn()}
        />
      </DesignerProvider>,
    )

    const editButton = screen.getByRole('button', { name: /Chỉnh sửa Overview/i })
    const actionsOverlay = editButton.closest('div')
    expect(actionsOverlay?.className).toContain('absolute')
    expect(actionsOverlay?.className).toContain('pointer-events-none')
  })
})
