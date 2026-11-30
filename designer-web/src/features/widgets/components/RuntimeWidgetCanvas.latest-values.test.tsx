import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, TagWriter, WidgetAction } from '../types'
import { RuntimeWidgetCanvas } from './RuntimeWidgetCanvas'

// A widget re-renders only when the tags it shows change. Its actions must still read the newest
// tag values, or a toggle / increment / bit write of an unbound tag is computed from an old reading.

// Stable handlers, as in the runtime shell: otherwise every re-render passes the memo.
const noop = () => {}

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: String(value), datasourceId: 'd' })

function button(actions: WidgetAction[], bindings: DesignerWidget['bindings'] = []): DesignerWidget {
  return {
    id: 'btn',
    type: 'BUTTON',
    x: 0,
    y: 0,
    width: 120,
    height: 40,
    rotation: 0,
    zIndex: 1,
    config: { text: 'Run' },
    bindings,
    actions,
  } as DesignerWidget
}

const writeAction = (config: Record<string, unknown>): WidgetAction =>
  ({ event: 'CLICK', action: 'WRITE_TAG', target: 'tw', config }) as WidgetAction

function renderCanvas(widget: DesignerWidget, values: TagValueSnapshot, onWriteTag: TagWriter) {
  const view = render(
    <RuntimeWidgetCanvas
      widgets={[widget]}
      width={400}
      height={300}
      values={values}
      onWriteTag={onWriteTag}
      onClosePopup={noop}
    />,
  )
  const update = (next: TagValueSnapshot) =>
    view.rerender(
      <RuntimeWidgetCanvas
        widgets={[widget]}
        width={400}
        height={300}
        values={next}
        onWriteTag={onWriteTag}
        onClosePopup={noop}
      />,
    )
  return { update }
}

const clickRun = () => fireEvent.click(screen.getByRole('button', { name: /Run/ }))

describe('RuntimeWidgetCanvas actions read the newest tag values', () => {
  it('increments from the newest reading of an unbound tag', () => {
    const onWriteTag = vi.fn()
    const { update } = renderCanvas(
      button([writeAction({ mode: 'increment', value: 1 })]),
      { tw: reading(1) },
      onWriteTag,
    )
    update({ tw: reading(5) })
    clickRun()
    expect(onWriteTag).toHaveBeenCalledWith('tw', 6)
  })

  it('toggles a tag whose first reading arrived after the first render', () => {
    const onWriteTag = vi.fn()
    const { update } = renderCanvas(button([writeAction({ mode: 'toggle' })]), {}, onWriteTag)
    update({ tw: reading(true) })
    clickRun()
    expect(onWriteTag).toHaveBeenCalledWith('tw', false)
  })

  it('flips one bit of the newest word, keeping the other bits', () => {
    const onWriteTag = vi.fn()
    const { update } = renderCanvas(
      button([writeAction({ mode: 'bit-toggle', bit: 0 })]),
      { tw: reading(0b0000) },
      onWriteTag,
    )
    update({ tw: reading(0b0110) })
    clickRun()
    expect(onWriteTag).toHaveBeenCalledWith('tw', 0b0111)
  })
})

describe('RuntimeWidgetCanvas VALUE_CHANGE on its own watched tags', () => {
  it('runs when a watched tag the widget does not show changes', async () => {
    const onWriteTag = vi.fn()
    const widget = button([
      {
        event: 'VALUE_CHANGE',
        action: 'WRITE_TAG',
        target: 'out',
        config: { tagIds: ['watched'], debounceMs: 0, mode: 'set', value: 1 },
      } as WidgetAction,
    ])
    const { update } = renderCanvas(widget, { watched: reading(1) }, onWriteTag)
    update({ watched: reading(2) })
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledWith('out', 1))
  })
})
