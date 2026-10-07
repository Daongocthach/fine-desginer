import { act, fireEvent, render } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { createTestQueryClient } from '@/test/render'
import { DesignerProvider, useDesignerStoreApi, type DesignerStoreApi } from '../stores/designer.store'
import { DesignerCanvas } from './DesignerCanvas'

const screen = { id: 's1', projectId: 'p1', name: 'Main', width: 800, height: 600 }

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 0,
    y: 0,
    width: 40,
    height: 20,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  }
}

function renderCanvas(widgets: DesignerWidget[]) {
  let store!: DesignerStoreApi
  function Grab() {
    store = useDesignerStoreApi()
    return null
  }
  const view = render(
    <QueryClientProvider client={createTestQueryClient()}>
      <DesignerProvider initial={{ screen, widgets }}>
        <Grab />
        <DesignerCanvas showGrid={false} />
      </DesignerProvider>
    </QueryClientProvider>,
  )
  return { ...view, store, element: (id: string) => view.container.querySelector(`[data-widget-id="${id}"]`)! }
}

/** Pointer events with coordinates; moves are processed on the next animation frame. */
function pointer(type: string, target: EventTarget, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.assign(event, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
  act(() => {
    target.dispatchEvent(event)
  })
}

describe('DesignerCanvas', () => {
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 0
    })
    Element.prototype.setPointerCapture ??= () => undefined
    Element.prototype.releasePointerCapture ??= () => undefined
    Element.prototype.hasPointerCapture ??= () => false
  })
  afterEach(() => vi.restoreAllMocks())

  it('keeps a dragged child inside its parent and commits once on release', () => {
    const { store, element } = renderCanvas([
      widget('panel', { type: 'PANEL', x: 100, y: 100, width: 200, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 110, y: 110, zIndex: 1 }),
    ])
    const revision = store.getState().documentRevision

    pointer('pointerdown', element('child'), 0, 0)
    pointer('pointermove', window, 50, 0)
    pointer('pointermove', window, 1000, 1000)
    pointer('pointerup', window, 1000, 1000)

    expect(store.getState().widgets.find(({ id }) => id === 'child')).toMatchObject({ x: 260, y: 180 })
    expect(store.getState().documentRevision).toBe(revision + 1)
    expect(store.getState().past).toHaveLength(1)
  })

  it('uses the current document when it changes during a drag', () => {
    const { store, element } = renderCanvas([
      widget('panel', { type: 'PANEL', x: 100, y: 100, width: 200, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 110, y: 110, zIndex: 1 }),
    ])

    pointer('pointerdown', element('child'), 0, 0)
    pointer('pointermove', window, 10, 0)
    // The parent grows while the pointer is down (e.g. a remote reload).
    act(() => store.getState().actions.updateWidget('panel', { width: 600 }))
    pointer('pointermove', window, 1000, 0)
    pointer('pointerup', window, 1000, 0)

    expect(store.getState().widgets.find(({ id }) => id === 'child')?.x).toBe(660)
  })

  it('restores the widget when the pointer is cancelled', () => {
    const { store, element } = renderCanvas([widget('a', { x: 10, y: 10 })])

    pointer('pointerdown', element('a'), 0, 0)
    pointer('pointermove', window, 100, 100)
    expect((element('a') as HTMLElement).style.left).toBe('110px')
    pointer('pointercancel', window, 100, 100)

    expect((element('a') as HTMLElement).style.left).toBe('10px')
    expect(store.getState().widgets[0]).toMatchObject({ x: 10, y: 10 })
    expect(store.getState().past).toHaveLength(0)
  })

  it('makes one undo step of typing into a widget on the canvas', () => {
    const { store, element, getByRole } = renderCanvas([widget('a', { config: { text: '' } })])

    fireEvent.doubleClick(element('a'))
    const input = getByRole('textbox')
    for (const text of ['H', 'Hi', 'Hi!']) fireEvent.change(input, { target: { value: text } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(store.getState().widgets[0].config.text).toBe('Hi!')
    expect(store.getState().past).toHaveLength(1)
    act(() => store.getState().actions.undo())
    expect(store.getState().widgets[0].config.text).toBe('')
  })

  it('inserts widget when palettePointerDrop updates after mount', () => {
    let store!: DesignerStoreApi
    function Grab() {
      store = useDesignerStoreApi()
      return null
    }
    const { rerender } = render(
      <QueryClientProvider client={createTestQueryClient()}>
        <DesignerProvider initial={{ screen, widgets: [] }}>
          <Grab />
          <DesignerCanvas showGrid={false} palettePointerDrop={null} />
        </DesignerProvider>
      </QueryClientProvider>,
    )
    expect(store.getState().widgets.length).toBe(0)

    rerender(
      <QueryClientProvider client={createTestQueryClient()}>
        <DesignerProvider initial={{ screen, widgets: [] }}>
          <Grab />
          <DesignerCanvas
            showGrid={false}
            palettePointerDrop={{
              id: 1,
              item: { type: 'BUTTON', label: 'Button' },
            }}
          />
        </DesignerProvider>
      </QueryClientProvider>,
    )
    expect(store.getState().widgets.length).toBe(1)
  })

  it('selects a table cell without dragging the table', () => {
    const table = widget('table', {
      type: 'TAG_TABLE',
      x: 50,
      y: 50,
      width: 300,
      height: 200,
      config: {
        columns: [{ id: 'c1', label: 'Name', kind: 'text' }],
        rows: [{ id: 'r1', cells: { c1: { text: 'Pump' } } }],
      },
    })
    const { store, element } = renderCanvas([table])
    const cell = element('table').querySelector('[data-table-cell="b:r1:c1"]')!

    pointer('pointerdown', cell, 60, 60)
    pointer('pointermove', window, 200, 200)
    pointer('pointerup', window, 200, 200)

    expect(store.getState().selectedIds).toEqual(['table'])
    expect(store.getState().selectedCell).toEqual({ widgetId: 'table', key: 'b:r1:c1' })
    expect(store.getState().widgets[0]).toMatchObject({ x: 50, y: 50 })
    expect(store.getState().past).toHaveLength(0)
    expect(element('table').querySelector('style')?.textContent).toContain('[data-table-cell="b:r1:c1"]')
  })

  it('clamps dragged widgets to main screen bounds', () => {
    const { store, element } = renderCanvas([
      widget('top-level', { x: 100, y: 100, width: 80, height: 40 }),
    ])

    // Drag far to top-left (negative coordinates)
    pointer('pointerdown', element('top-level'), 100, 100)
    pointer('pointermove', window, -500, -500)
    pointer('pointerup', window, -500, -500)

    expect(store.getState().widgets.find(({ id }) => id === 'top-level')).toMatchObject({ x: 0, y: 0 })

    // Drag far beyond bottom-right (screen width 800, height 600)
    pointer('pointerdown', element('top-level'), 0, 0)
    pointer('pointermove', window, 2000, 2000)
    pointer('pointerup', window, 2000, 2000)

    expect(store.getState().widgets.find(({ id }) => id === 'top-level')).toMatchObject({
      x: screen.width - 80,
      y: screen.height - 40,
    })
  })

  it('clamps resized widgets to main screen bounds', () => {
    const { store, element } = renderCanvas([
      widget('top-level', { x: 700, y: 500, width: 80, height: 80 }),
    ])

    // Click widget to select it
    pointer('pointerdown', element('top-level'), 710, 510)
    pointer('pointerup', element('top-level'), 710, 510)

    // Resize via SE handle far beyond bottom-right
    const handleSE = element('top-level').querySelector('button[aria-label="Đổi kích thước góc dưới bên phải"]')!
    pointer('pointerdown', handleSE, 780, 580)
    pointer('pointermove', window, 1500, 1500)
    pointer('pointerup', window, 1500, 1500)

    expect(store.getState().widgets.find(({ id }) => id === 'top-level')).toMatchObject({
      x: 700,
      y: 500,
      width: screen.width - 700,
      height: screen.height - 500,
    })
  })
})


