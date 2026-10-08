import { screen as view, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screenKeys } from '@/features/screens/screens.keys'
import * as screenServices from '@/features/screens/services'
import type { Screen } from '@/features/screens/types'
import * as widgetServices from '@/features/widgets/services'
import type { DesignerWidget } from '@/features/widgets/types'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { createTestQueryClient, deferred, renderWithProviders } from '@/test/render'
import DesignerPage from './DesignerPage'

vi.mock('@/features/screens/services', () => ({ getScreen: vi.fn() }))
vi.mock('@/features/widgets/services', () => ({ listScreenWidgets: vi.fn() }))
vi.mock('@/features/designer/components/DesignerWorkspace', async () => {
  const { useDesignerStore } = await import('@/features/designer/stores/designer.store')
  return {
    DesignerWorkspace: () => {
      const ids = useDesignerStore((state) => state.widgets.map((widget) => widget.id).join(','))
      const version = useDesignerStore((state) => state.serverVersion)
      return <p data-testid="workspace">{`${ids}@${version}`}</p>
    },
  }
})

const storedScreen = (designVersion: number): Screen =>
  ({
    id: 'screen-1',
    projectId: 'project-1',
    name: 'Main',
    type: 'PAGE',
    width: 800,
    height: 600,
    isStartup: true,
    designVersion,
    createdAt: '',
    updatedAt: '',
  }) as Screen

const widget = (id: string): DesignerWidget => ({
  id,
  type: 'TEXT',
  name: id,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  zIndex: 0,
  config: {},
})

function renderPage(queryClient = createTestQueryClient()) {
  return renderWithProviders(
    <Routes>
      <Route path="/designer/:screenId" element={<DesignerPage />} />
    </Routes>,
    { queryClient, route: '/designer/screen-1' },
  )
}

describe('DesignerPage', () => {
  beforeEach(() => {
    vi.mocked(screenServices.getScreen).mockReset()
    vi.mocked(widgetServices.listScreenWidgets).mockReset()
  })

  it('opens the editor from freshly fetched data, not from a cached copy', async () => {
    const queryClient = createTestQueryClient()
    // A copy cached before another tab deleted widget w2.
    queryClient.setQueryData(screenKeys.detail('screen-1'), storedScreen(3))
    queryClient.setQueryData(widgetKeys.screen('screen-1'), [widget('w1'), widget('w2')])
    vi.mocked(screenServices.getScreen).mockResolvedValue(storedScreen(4))
    vi.mocked(widgetServices.listScreenWidgets).mockResolvedValue([widget('w1')])

    renderPage(queryClient)

    expect(await view.findByTestId('workspace')).toHaveTextContent('w1@4')
  })

  it('fetches the widgets only after the screen version', async () => {
    const screenRequest = deferred<Screen>()
    vi.mocked(screenServices.getScreen).mockReturnValue(screenRequest.promise)
    vi.mocked(widgetServices.listScreenWidgets).mockResolvedValue([widget('w1')])

    renderPage()
    await waitFor(() => expect(screenServices.getScreen).toHaveBeenCalled())
    expect(widgetServices.listScreenWidgets).not.toHaveBeenCalled()

    screenRequest.resolve(storedScreen(2))
    expect(await view.findByTestId('workspace')).toHaveTextContent('w1@2')
  })
})
