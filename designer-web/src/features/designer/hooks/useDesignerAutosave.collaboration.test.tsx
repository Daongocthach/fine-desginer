import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as screenServices from '@/features/screens/services'
import type { SavedScreenDesign, SaveScreenDesignPayload } from '@/features/screens/types'
import { DESIGN_VERSION_CONFLICT } from '@/features/screens/utils/design-conflict.utils'
import { ApiError } from '@/services/api'
import { createTestQueryClient } from '@/test/render'
import { AUTOSAVE_DELAY_MS } from '../constants'
import { DesignerProvider, useDesignerStoreApi } from '../stores/designer.store'
import { useDesignerAutosave } from './useDesignerAutosave'
import type { DesignerCollaboration } from './useDesignerCollaboration'

vi.mock('@/features/screens/services', () => ({ saveScreenDesign: vi.fn() }))
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useBlocker: vi.fn(() => ({ state: 'unblocked' })),
  useBeforeUnload: vi.fn(),
}))

const conflict = () => new ApiError('changed', { status: 409, code: DESIGN_VERSION_CONFLICT })

function saved(version: number): SavedScreenDesign {
  return {
    id: 'screen-1',
    projectId: 'project-1',
    name: 'Main',
    type: 'PAGE',
    width: 800,
    height: 600,
    isStartup: true,
    designVersion: version,
    sortOrder: 0,
    groupId: null,
    createdAt: '',
    updatedAt: '',
    widgets: [],
  }
}

function renderAutosave(collaboration: DesignerCollaboration) {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DesignerProvider
        initial={{
          screen: { id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 1 },
          widgets: [{ id: 'w1', type: 'TEXT', x: 0, y: 0, width: 10, height: 10, rotation: 0, zIndex: 0, config: {} }],
        }}
      >
        {children}
      </DesignerProvider>
    </QueryClientProvider>
  )
  return renderHook(
    () => ({
      autosave: useDesignerAutosave({
        screenId: 'screen-1',
        locale: 'vi',
        widgetsForSave: (widgets) => widgets,
        collaboration,
      }),
      store: useDesignerStoreApi(),
    }),
    { wrapper },
  )
}

const payload = (call: number) =>
  vi.mocked(screenServices.saveScreenDesign).mock.calls[call][1] as SaveScreenDesignPayload

describe('useDesignerAutosave with collaboration', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(screenServices.saveScreenDesign).mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('repeats a save on top of a version stored by a collaborator it follows', async () => {
    const ref: { store?: ReturnType<typeof useDesignerStoreApi> } = {}
    const collaboration: DesignerCollaboration = {
      clientId: () => 'peer-1',
      resolveConflict: vi.fn(async () => {
        ref.store!.getState().actions.adoptServerVersion(3)
        return true
      }),
      registerFlush: vi.fn(),
    }
    vi.mocked(screenServices.saveScreenDesign).mockRejectedValueOnce(conflict()).mockResolvedValueOnce(saved(4))
    const { result } = renderAutosave(collaboration)
    const store = result.current.store
    ref.store = store

    act(() => store.getState().actions.updateWidget('w1', { x: 5 }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })

    expect(collaboration.resolveConflict).toHaveBeenCalledWith(1)
    expect(payload(0)).toMatchObject({ expectedVersion: 1, clientId: 'peer-1' })
    expect(payload(1)).toMatchObject({ expectedVersion: 3, clientId: 'peer-1' })
    expect(store.getState()).toMatchObject({ saveState: 'saved', serverVersion: 4, saveConflict: false })
    expect(collaboration.registerFlush).toHaveBeenCalledWith(expect.any(Function))
  })

  it('stops with a conflict when the newer version is not explained by collaborators', async () => {
    const collaboration: DesignerCollaboration = {
      clientId: () => undefined,
      resolveConflict: vi.fn(async () => false),
      registerFlush: vi.fn(),
    }
    vi.mocked(screenServices.saveScreenDesign).mockRejectedValueOnce(conflict())
    const { result } = renderAutosave(collaboration)

    act(() => result.current.store.getState().actions.updateWidget('w1', { x: 5 }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })

    expect(payload(0).clientId).toBeUndefined()
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    expect(result.current.store.getState().saveConflict).toBe(true)
  })
})
