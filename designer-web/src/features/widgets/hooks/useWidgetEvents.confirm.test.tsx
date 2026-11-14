import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '../types'
import { useWidgetEvents } from './useWidgetEvents'

function widgetWith(confirm: unknown): DesignerWidget {
  return {
    id: 'b',
    type: 'BUTTON',
    name: 'Stop',
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 0,
    config: {},
    actions: [
      { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 'a', sortOrder: 0, config: confirm ? { confirm } : {} },
      { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 'b', sortOrder: 1 },
    ],
  } as DesignerWidget
}

function setup(confirm: unknown, answer: boolean) {
  const onNavigate = vi.fn()
  const requestWrite = vi.fn(() => Promise.resolve(answer))
  const { result } = renderHook(() =>
    useWidgetEvents({
      widget: widgetWith(confirm),
      runtime: true,
      disabled: false,
      widgetName: 'Stop',
      boundValues: {},
      widgetConfirms: false,
      requestWrite,
      onNavigate,
    }),
  )
  return { events: result.current, onNavigate, requestWrite }
}

describe('useWidgetEvents confirmation', () => {
  it('asks first and runs every action after OK', async () => {
    const { events, onNavigate, requestWrite } = setup({ enabled: true, message: 'Sure?', title: 'Stop line' }, true)
    events.dispatch('CLICK')
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(2))
    expect(requestWrite).toHaveBeenCalledTimes(1)
    expect(requestWrite).toHaveBeenCalledWith(
      expect.objectContaining({ confirm: true, message: 'Sure?', title: 'Stop line' }),
    )
  })

  it('skips all actions when cancelled', async () => {
    const { events, onNavigate, requestWrite } = setup({ enabled: true, message: 'Sure?' }, false)
    events.dispatch('CLICK')
    await vi.waitFor(() => expect(requestWrite).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('runs at once when confirmation is disabled or absent', async () => {
    for (const confirm of [undefined, { enabled: false, message: 'x' }]) {
      const { events, onNavigate, requestWrite } = setup(confirm, false)
      events.dispatch('CLICK')
      await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(2))
      expect(requestWrite).not.toHaveBeenCalled()
    }
  })
})
