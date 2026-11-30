import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toastError } from '@/common/components/ui/sonner'
import * as screenServices from '@/features/screens/services'
import type { SavedScreenDesign, SaveScreenDesignPayload } from '@/features/screens/types'
import { DESIGN_VERSION_CONFLICT } from '@/features/screens/utils/design-conflict.utils'
import type { DesignerWidget } from '@/features/widgets/types'
import { ApiError } from '@/services/api'
import { createTestQueryClient, deferred } from '@/test/render'
import { AUTOSAVE_DELAY_MS, AUTOSAVE_RETRY_DELAY_MS } from '../constants'
import { DesignerProvider, useDesignerStoreApi } from '../stores/designer.store'
import { useDesignerAutosave } from './useDesignerAutosave'

vi.mock('@/features/screens/services', () => ({ saveScreenDesign: vi.fn() }))
vi.mock('@/common/components/ui/sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
  toastError: vi.fn(),
}))
// The leave prompt needs a data router; it is not what these tests cover.
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useBlocker: vi.fn(() => ({ state: 'unblocked' })),
  useBeforeUnload: vi.fn(),
}))

const textWidget: DesignerWidget = {
  id: 'w1',
  type: 'TEXT',
  name: 'Label',
  x: 10,
  y: 10,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: { text: 'Hi' },
}

function savedDesign(version: number): SavedScreenDesign {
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

function renderAutosave() {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DesignerProvider
        initial={{
          screen: { id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 1 },
          widgets: [textWidget],
        }}
      >
        {children}
      </DesignerProvider>
    </QueryClientProvider>
  )
  return renderHook(
    () => ({
      autosave: useDesignerAutosave({ screenId: 'screen-1', locale: 'vi', widgetsForSave: (widgets) => widgets }),
      store: useDesignerStoreApi(),
    }),
    { wrapper },
  )
}

const savedX = (call: number) =>
  (vi.mocked(screenServices.saveScreenDesign).mock.calls[call][1] as SaveScreenDesignPayload).widgets[0].position.x

describe('useDesignerAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(screenServices.saveScreenDesign).mockReset()
    vi.mocked(toastError).mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves edits made during a save right after it, without marking them saved early', async () => {
    const first = deferred<SavedScreenDesign>()
    const second = deferred<SavedScreenDesign>()
    vi.mocked(screenServices.saveScreenDesign).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()

    act(() => actions.updateWidget('w1', { x: 50 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    expect(savedX(0)).toBe(50)
    expect(result.current.autosave.saveState).toBe('saving')

    // Edited while the first save is on its way; it must not be sent in parallel.
    act(() => actions.updateWidget('w1', { x: 60 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)

    await act(async () => first.resolve(savedDesign(2)))
    expect(result.current.store.getState().serverVersion).toBe(2)
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(2)
    expect(savedX(1)).toBe(60)
    expect(result.current.autosave.hasUnsavedChanges).toBe(true)

    await act(async () => second.resolve(savedDesign(3)))
    expect(result.current.autosave.saveState).toBe('saved')
    expect(result.current.autosave.hasUnsavedChanges).toBe(false)
  })

  it('retries a failed save after the retry delay', async () => {
    vi.mocked(screenServices.saveScreenDesign)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(savedDesign(2))
    const { result } = renderAutosave()

    act(() => result.current.store.getState().actions.updateWidget('w1', { x: 50 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(result.current.autosave.saveState).toBe('error')
    expect(result.current.store.getState().error).toBe('offline')

    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_RETRY_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(2)
    expect(result.current.autosave.saveState).toBe('saved')
  })

  it('does not report a failed save of an older revision as an error of newer edits', async () => {
    const first = deferred<SavedScreenDesign>()
    vi.mocked(screenServices.saveScreenDesign).mockReturnValueOnce(first.promise).mockResolvedValueOnce(savedDesign(2))
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()

    act(() => actions.updateWidget('w1', { x: 50 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    act(() => actions.updateWidget('w1', { x: 60 }))

    await act(async () => first.reject(new Error('offline')))
    expect(result.current.store.getState().error).toBeNull()
    expect(result.current.autosave.saveState).toBe('dirty')

    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(2)
    expect(savedX(1)).toBe(60)
    expect(result.current.autosave.saveState).toBe('saved')
  })

  it('restarts the delay on every edit and saves the latest document once', async () => {
    vi.mocked(screenServices.saveScreenDesign).mockResolvedValue(savedDesign(2))
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()

    for (const x of [20, 30, 40]) {
      act(() => actions.updateWidgetConfig('w1', { text: String(x) }, { historyGroup: 'config:w1:text' }))
      await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS / 2))
    }
    expect(screenServices.saveScreenDesign).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    const payload = vi.mocked(screenServices.saveScreenDesign).mock.calls[0][1] as SaveScreenDesignPayload
    expect(payload.widgets[0]).toMatchObject({ config: expect.objectContaining({ text: '40' }) })
    expect(result.current.autosave.saveState).toBe('saved')
  })

  it('does not re-render its host for edits that keep the save state', async () => {
    vi.mocked(screenServices.saveScreenDesign).mockResolvedValue(savedDesign(2))
    let renders = 0
    const queryClient = createTestQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <DesignerProvider
          initial={{
            screen: { id: 'screen-1', projectId: 'project-1', width: 800, height: 600 },
            widgets: [textWidget],
          }}
        >
          {children}
        </DesignerProvider>
      </QueryClientProvider>
    )
    const { result } = renderHook(
      () => {
        renders += 1
        return {
          autosave: useDesignerAutosave({ screenId: 'screen-1', locale: 'vi', widgetsForSave: (widgets) => widgets }),
          store: useDesignerStoreApi(),
        }
      },
      { wrapper },
    )
    const { actions } = result.current.store.getState()
    act(() => actions.updateWidget('w1', { x: 11 }))
    const afterFirstEdit = renders
    act(() => actions.updateWidget('w1', { x: 12 }))
    act(() => actions.updateWidget('w1', { x: 13 }))

    expect(renders).toBe(afterFirstEdit)
  })

  it('sends the server version each save is based on', async () => {
    vi.mocked(screenServices.saveScreenDesign)
      .mockResolvedValueOnce(savedDesign(2))
      .mockResolvedValueOnce(savedDesign(3))
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()
    const expectedVersion = (call: number) =>
      (vi.mocked(screenServices.saveScreenDesign).mock.calls[call][1] as SaveScreenDesignPayload).expectedVersion

    act(() => actions.updateWidget('w1', { x: 50 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    act(() => actions.updateWidget('w1', { x: 60 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))

    expect(expectedVersion(0)).toBe(1)
    expect(expectedVersion(1)).toBe(2)
  })

  it('stops saving after a version conflict until the latest design is loaded', async () => {
    vi.mocked(screenServices.saveScreenDesign)
      .mockRejectedValueOnce(new ApiError('changed', { status: 409, code: DESIGN_VERSION_CONFLICT }))
      .mockResolvedValue(savedDesign(6))
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()

    act(() => actions.removeWidgets(['w1']))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(result.current.store.getState()).toMatchObject({ saveConflict: true, saveState: 'error' })
    expect(result.current.autosave.hasUnsavedChanges).toBe(true)

    // Neither retries nor further edits may write the outdated copy.
    act(() => actions.addWidget({ type: 'TEXT', name: 'New', x: 0, y: 0, width: 10, height: 10 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_RETRY_DELAY_MS * 3))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)

    // Loading the stored design (version 5) clears the conflict; saving resumes on that version.
    act(() =>
      actions.load({ id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 5 }, [textWidget]),
    )
    expect(result.current.store.getState().saveConflict).toBe(false)
    act(() => actions.updateWidget('w1', { x: 70 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(2)
    expect(
      (vi.mocked(screenServices.saveScreenDesign).mock.calls[1][1] as SaveScreenDesignPayload).expectedVersion,
    ).toBe(5)
    expect(result.current.autosave.saveState).toBe('saved')
  })

  it('saves at once when flushed', async () => {
    vi.mocked(screenServices.saveScreenDesign).mockResolvedValue(savedDesign(2))
    const { result } = renderAutosave()

    act(() => result.current.store.getState().actions.updateWidget('w1', { x: 50 }))
    await act(async () => result.current.autosave.flush())

    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    expect(result.current.autosave.saveState).toBe('saved')
  })

  it('does not retry when the save fails with a client validation error (400), showing one toast until a new edit', async () => {
    vi.mocked(screenServices.saveScreenDesign)
      .mockRejectedValueOnce(new ApiError('Widget Sign in button: action "LOGIN" is not supported', { status: 400 }))
      .mockResolvedValueOnce(savedDesign(2))
    const { result } = renderAutosave()
    const { actions } = result.current.store.getState()

    act(() => actions.updateWidget('w1', { x: 50 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))

    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    expect(result.current.autosave.saveState).toBe('error')
    expect(result.current.store.getState().saveRetryable).toBe(false)
    expect(toastError).toHaveBeenCalledTimes(1)

    // Advancing past the retry delay does NOT trigger a second PUT or another toast
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_RETRY_DELAY_MS * 2))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(1)
    expect(toastError).toHaveBeenCalledTimes(1)

    // Making a new edit resumes autosaving and triggers a new PUT
    act(() => actions.updateWidget('w1', { x: 60 }))
    expect(result.current.store.getState().saveRetryable).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(screenServices.saveScreenDesign).toHaveBeenCalledTimes(2)
    expect(savedX(1)).toBe(60)
    expect(result.current.autosave.saveState).toBe('saved')
  })
})
