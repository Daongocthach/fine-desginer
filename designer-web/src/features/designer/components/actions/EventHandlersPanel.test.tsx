import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventHandlersPanel } from './EventHandlersPanel'

const mutate = vi.fn()
const mutateAsync = vi.fn().mockResolvedValue(undefined)

vi.mock('@/features/event-handlers/hooks', () => ({
  useEventHandlers: () => ({ data: [], isPending: false, error: null, dataUpdatedAt: 1 }),
  useReplaceEventHandlers: () => ({ mutate, mutateAsync, isPending: false, error: null }),
}))
vi.mock('@/features/project-code/hooks/useProjectCode', () => ({ useProjectCode: () => ({ data: [] }) }))
vi.mock('@/features/projects/hooks', () => ({ useProjectLanguages: () => ({ data: [] }) }))
vi.mock('@/features/screens/hooks', () => ({ useProjectScreens: () => ({ data: [] }) }))
vi.mock('@/features/tags/hooks', () => ({ useProjectTags: () => ({ data: [] }) }))
vi.mock('./EventActionsEditor', () => ({
  EventActionsEditor: ({ onChange }: { onChange: (next: unknown[]) => void }) => (
    <button type="button" onClick={() => onChange([{ event: 'SCREEN_OPEN', action: 'RUN_SCRIPT', config: {} }])}>
      edit
    </button>
  ),
}))

describe('EventHandlersPanel', () => {
  beforeEach(() => {
    mutate.mockClear()
    mutateAsync.mockClear()
  })

  it('saves unsaved edits when the panel goes away', () => {
    const view = render(<EventHandlersPanel projectId="p1" screenId="s1" />)
    fireEvent.click(screen.getByText('edit'))
    view.unmount()
    expect(mutate).toHaveBeenCalledTimes(1)
    expect(mutate.mock.calls[0][0]).toMatchObject({
      screenId: 's1',
      handlers: [{ event: 'SCREEN_OPEN', action: 'RUN_SCRIPT' }],
    })
  })

  it('does not save on leave without edits', () => {
    render(<EventHandlersPanel projectId="p1" screenId="s1" />).unmount()
    expect(mutate).not.toHaveBeenCalled()
  })

  it('saves shortly after the last edit, then not again on leave', async () => {
    vi.useFakeTimers()
    try {
      mutate.mockImplementation((_input, options?: { onSuccess?: () => void }) => options?.onSuccess?.())
      const view = render(<EventHandlersPanel projectId="p1" screenId="s1" />)
      fireEvent.click(screen.getByText('edit'))
      expect(mutate).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1000)
      expect(mutate).toHaveBeenCalledTimes(1)
      view.unmount()
      expect(mutate).toHaveBeenCalledTimes(1)
    } finally {
      mutate.mockReset()
      vi.useRealTimers()
    }
  })
})
