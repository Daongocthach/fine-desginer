import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '../types'
import { useWidgetEvents } from './useWidgetEvents'

const widget = {
  id: 'm',
  type: 'MODEL_3D',
  name: 'Line',
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  rotation: 0,
  zIndex: 0,
  config: {},
  actions: [
    { event: 'PART_CLICK', action: 'NAVIGATE_SCREEN', target: 'pump', config: { partKey: '0/1' } },
    { event: 'PART_CLICK', action: 'NAVIGATE_SCREEN', target: 'fan', config: { partKey: '0/2' } },
    { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 'whole' },
  ],
} as DesignerWidget

function setup(runtime = true) {
  const onNavigate = vi.fn()
  const { result } = renderHook(() =>
    useWidgetEvents({
      widget,
      runtime,
      disabled: false,
      widgetName: 'Line',
      boundValues: {},
      widgetConfirms: false,
      requestWrite: () => Promise.resolve(true),
      onNavigate,
    }),
  )
  return { events: result.current, onNavigate }
}

describe('useWidgetEvents PART_CLICK', () => {
  it('runs the chain of the clicked part only', async () => {
    const { events, onNavigate } = setup()
    expect(events.chains.PART_CLICK).toHaveLength(2)
    events.dispatch('PART_CLICK', { targetId: '0/2' })
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith('fan'))
    expect(onNavigate).toHaveBeenCalledTimes(1)
  })

  it('does nothing for a part without actions, or outside runtime', async () => {
    const { events, onNavigate } = setup()
    events.dispatch('PART_CLICK', { targetId: '0/9' })
    setup(false).events.dispatch('PART_CLICK', { targetId: '0/1' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onNavigate).not.toHaveBeenCalled()
  })
})
