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

  it('keeps resize handles the same screen size as zoom changes', () => {
    const { store, element } = renderCanvas([widget('a', { x: 100, y: 100 })])
    fireEvent.doubleClick(element('a'))
    const handle = () => element('a').querySelector<HTMLElement>('[data-resize-handle="se"]')!
    expect(handle().style.width).toBe('10px')
    act(() => store.getState().actions.setZoom(4))
    expect(handle().style.width).toBe('2.5px')
    expect(handle().style.height).toBe('2.5px')
  })

  it('moves by a fractional pixel at high zoom without enabling grid snapping', () => {
    const { store, element } = renderCanvas([widget('a', { x: 100, y: 100 })])
    act(() => store.getState().actions.setZoom(4))
    expect(store.getState().snapToGrid).toBe(false)
    fireEvent.doubleClick(element('a'))
    pointer('pointerdown', element('a'), 0, 0)
    pointer('pointermove', window, 5, 0)
    pointer('pointerup', window, 5, 0)
    expect(store.getState().widgets[0].x).toBe(101.3)
  })

  it('keeps a dragged child inside its parent and commits once on release', () => {
    const { store, element } = renderCanvas([
      widget('panel', { type: 'PANEL', x: 100, y: 100, width: 200, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 110, y: 110, zIndex: 1 }),
    ])
    const revision = store.getState().documentRevision

    fireEvent.doubleClick(element('child'))
    pointer('pointerdown', element('child'), 0, 0)
    pointer('pointermove', window, 50, 0)
    pointer('pointermove', window, 1000, 1000)
    pointer('pointerup', window, 1000, 1000)

    expect(store.getState().widgets.find(({ id }) => id === 'child')).toMatchObject({ x: 260, y: 180 })
    expect(store.getState().documentRevision).toBe(revision + 1)
    expect(store.getState().past).toHaveLength(1)
  })

  it('moves the children of every selected card when dragging a multi-selection', () => {
    const { store, element } = renderCanvas([
      widget('cardA', { type: 'PANEL', x: 100, y: 100, width: 100, height: 100, zIndex: 1 }),
      widget('a1', { parentWidgetId: 'cardA', x: 110, y: 110, zIndex: 2 }),
      widget('cardB', { type: 'PANEL', x: 300, y: 100, width: 100, height: 100, zIndex: 3 }),
      widget('b1', { parentWidgetId: 'cardB', x: 310, y: 110, zIndex: 4 }),
    ])
    act(() => store.getState().actions.select(['cardA', 'cardB']))

    pointer('pointerdown', element('cardA'), 0, 0)
    pointer('pointermove', window, 50, 20)
    pointer('pointerup', window, 50, 20)

    const byId = (id: string) => store.getState().widgets.find((item) => item.id === id)
    expect(byId('cardB')).toMatchObject({ x: 350, y: 120 })
    expect(byId('b1')).toMatchObject({ x: 360, y: 130, parentWidgetId: 'cardB' })
    expect(byId('a1')).toMatchObject({ x: 160, y: 130, parentWidgetId: 'cardA' })
  })

  it('puts every widget of a dropped multi-selection into the card it lands on', () => {
    const { store, element } = renderCanvas([
      widget('card', { type: 'PANEL', x: 300, y: 100, width: 200, height: 200, zIndex: 1 }),
      widget('one', { x: 10, y: 110, zIndex: 2 }),
      widget('two', { x: 10, y: 150, zIndex: 3 }),
    ])
    act(() => store.getState().actions.select(['one', 'two']))

    pointer('pointerdown', element('one'), 0, 0)
    pointer('pointermove', window, 320, 0)
    pointer('pointerup', window, 320, 0)

    const byId = (id: string) => store.getState().widgets.find((item) => item.id === id)
    expect(byId('one')?.parentWidgetId).toBe('card')
    expect(byId('two')?.parentWidgetId).toBe('card')
  })

  it('uses the current document when it changes during a drag', () => {
    const { store, element } = renderCanvas([
      widget('panel', { type: 'PANEL', x: 100, y: 100, width: 200, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 110, y: 110, zIndex: 1 }),
    ])

    fireEvent.doubleClick(element('child'))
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

    fireEvent.doubleClick(element('a'))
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

  it('toggles font weight, italic, and underline using keyboard shortcuts while inline editing', () => {
    const { store, element, getByRole } = renderCanvas([
      widget('a', { config: { text: 'Hello', fontWeight: 400, fontStyle: 'normal' } }),
    ])

    fireEvent.doubleClick(element('a'))
    const input = getByRole('textbox')

    // Bold shortcut (Ctrl+B)
    fireEvent.keyDown(input, { key: 'b', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontWeight).toBe(700)

    // Bold shortcut again toggles back to 400
    fireEvent.keyDown(input, { key: 'b', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontWeight).toBe(400)

    // Italic shortcut (Ctrl+I)
    fireEvent.keyDown(input, { key: 'i', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontStyle).toBe('italic')

    // Italic shortcut again toggles to normal
    fireEvent.keyDown(input, { key: 'i', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontStyle).toBe('normal')

    // Underline shortcut (Ctrl+U)
    fireEvent.keyDown(input, { key: 'u', ctrlKey: true })
    expect(store.getState().widgets[0].config.textDecoration).toBe('underline')
    expect(store.getState().widgets[0].config.underline).toBe(true)

    // Underline shortcut again toggles to none
    fireEvent.keyDown(input, { key: 'u', ctrlKey: true })
    expect(store.getState().widgets[0].config.textDecoration).toBe('none')
    expect(store.getState().widgets[0].config.underline).toBe(false)

    // Font size increase (Ctrl+=)
    fireEvent.keyDown(input, { key: '=', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontSize).toBe(18)

    // Font size decrease (Ctrl+-)
    fireEvent.keyDown(input, { key: '-', ctrlKey: true })
    expect(store.getState().widgets[0].config.fontSize).toBe(16)

    // Strikethrough (Ctrl+Shift+X)
    fireEvent.keyDown(input, { key: 'x', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.textDecoration).toBe('line-through')

    // Align left (Ctrl+Shift+L)
    fireEvent.keyDown(input, { key: 'l', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.align).toBe('left')

    // Align center (Ctrl+Shift+E)
    fireEvent.keyDown(input, { key: 'e', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.align).toBe('center')

    // Align right (Ctrl+Shift+R)
    fireEvent.keyDown(input, { key: 'r', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.align).toBe('right')

    // Toggle wrap (Ctrl+Shift+W)
    fireEvent.keyDown(input, { key: 'w', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.wrap).toBe(false)

    // Toggle case (Ctrl+Shift+K)
    fireEvent.keyDown(input, { key: 'k', ctrlKey: true, shiftKey: true })
    expect(store.getState().widgets[0].config.text).toBe('HELLO')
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

  it('selects another cell of an already selected table with a tap, and still drags the table', () => {
    const table = widget('table', {
      type: 'TAG_TABLE',
      x: 50,
      y: 50,
      width: 300,
      height: 200,
      config: {
        columns: [
          { id: 'c1', label: 'Name', kind: 'text' },
          { id: 'c2', label: 'Value', kind: 'value' },
        ],
        rows: [{ id: 'r1', cells: { c1: { text: 'Pump' } } }],
      },
    })
    const { store, element } = renderCanvas([table])
    const cell = (key: string) => element('table').querySelector(`[data-table-cell="${key}"]`)!

    pointer('pointerdown', cell('b:r1:c1'), 60, 60)
    pointer('pointerup', window, 60, 60)
    expect(store.getState().selectedCell).toEqual({ widgetId: 'table', key: 'b:r1:c1' })

    // The table is selected now: a tap on the header picks the header cell (the whole column).
    pointer('pointerdown', cell('h:c2'), 200, 60)
    pointer('pointerup', window, 200, 60)
    expect(store.getState().selectedCell).toEqual({ widgetId: 'table', key: 'h:c2' })
    expect(store.getState().widgets[0]).toMatchObject({ x: 50, y: 50 })

    // A drag from a cell of the selected table moves the table (later than a double-click).
    const later = Date.now() + 1000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    pointer('pointerdown', cell('b:r1:c1'), 60, 60)
    pointer('pointermove', window, 100, 90)
    pointer('pointerup', window, 100, 90)
    expect(store.getState().widgets[0]).toMatchObject({ x: 90, y: 80 })
  })

  it('types the text of a table cell on the canvas after a double-click', () => {
    const table = widget('table', {
      type: 'TAG_TABLE',
      width: 300,
      height: 200,
      config: {
        columns: [{ id: 'c1', label: 'Name', kind: 'text' }],
        rows: [
          { id: 'r1', cells: { c1: { text: 'Pump' } } },
          { id: 'r2', cells: { c1: { text: 'Fan' } } },
        ],
      },
    })
    const { store, element } = renderCanvas([table])
    fireEvent.doubleClick(element('table').querySelector('[data-table-cell="b:r1:c1"]')!)
    const input = document.body.querySelector<HTMLInputElement>('input[aria-label="Nội dung ô"]')!
    expect(input.value).toBe('Pump')
    fireEvent.change(input, { target: { value: 'Pump 2' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(store.getState().widgets[0].config.rows).toEqual([
      { id: 'r1', cells: { c1: { text: 'Pump 2' } } },
      { id: 'r2', cells: { c1: { text: 'Fan' } } },
    ])
    // Enter goes on to the cell below.
    expect(store.getState().selectedCell).toEqual({ widgetId: 'table', key: 'b:r2:c1' })
    expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Nội dung ô"]')?.value).toBe('Fan')
  })

  it('clamps dragged widgets to main screen bounds', () => {
    const { store, element } = renderCanvas([widget('top-level', { x: 100, y: 100, width: 80, height: 40 })])

    fireEvent.doubleClick(element('top-level'))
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
    const { store, element } = renderCanvas([widget('top-level', { x: 700, y: 500, width: 80, height: 80 })])

    // Double-click widget to focus it and reveal resize handles
    fireEvent.doubleClick(element('top-level'))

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

  it('scales multiple selected widgets together when dragging selection resize handles', () => {
    const w1 = widget('w1', { x: 100, y: 100, width: 100, height: 100 })
    const w2 = widget('w2', { x: 200, y: 100, width: 100, height: 100 })
    const { container, store } = renderCanvas([w1, w2])

    // Select both widgets
    act(() => {
      store.getState().actions.select(['w1', 'w2'])
    })

    // Find selection bounds overlay and its SE handle
    const selectionBoundsEl = container.querySelector('[data-selection-bounds="true"]')!
    expect(selectionBoundsEl).toBeTruthy()

    // Bounding box spans x: 100 to 300 (width 200), y: 100 to 200 (height 100)
    const handleSE = selectionBoundsEl.querySelector('button[aria-label="Đổi kích thước góc dưới bên phải"]')!
    expect(handleSE).toBeTruthy()

    // Drag SE handle from 300, 200 to 500, 300 (+200 dx, +100 dy -> width becomes 400 (scaleX = 2), height becomes 200 (scaleY = 2))
    pointer('pointerdown', handleSE, 300, 200)
    pointer('pointermove', window, 500, 300)
    pointer('pointerup', window, 500, 300)

    // Verify w1 and w2 were scaled proportionally
    // w1: orig x: 100, y: 100, width: 100, height: 100 -> new x: 100, y: 100, width: 200, height: 200
    // w2: orig x: 200, y: 100, width: 100, height: 100 -> new x: 300, y: 100, width: 200, height: 200
    const stateWidgets = store.getState().widgets
    expect(stateWidgets.find((w) => w.id === 'w1')).toMatchObject({
      x: 100,
      y: 100,
      width: 200,
      height: 200,
    })
    expect(stateWidgets.find((w) => w.id === 'w2')).toMatchObject({
      x: 300,
      y: 100,
      width: 200,
      height: 200,
    })
  })

  it('clears widget selection and exits inline editing immediately when clicking outside', () => {
    const { store, container, queryByRole, getByRole, element } = renderCanvas([
      widget('txt', { type: 'TEXT', x: 20, y: 20, width: 80, height: 30 }),
      widget('btn', { type: 'BUTTON', x: 120, y: 20, width: 80, height: 30 }),
    ])

    // 1. Selecting widget and clicking outside on canvas
    act(() => {
      store.getState().actions.select(['txt'])
    })
    expect(store.getState().selectedIds).toEqual(['txt'])

    const canvasSurface = container.querySelector('[role="region"]')!
    // Pointerdown outside on empty canvas immediately unselects
    pointer('pointerdown', canvasSurface, 400, 400)
    expect(store.getState().selectedIds).toEqual([])

    // 2. Double click to start inline edit on text widget
    fireEvent.doubleClick(element('txt'))
    expect(getByRole('textbox')).toBeTruthy()

    // Pointerdown outside on empty canvas immediately closes inline editing and clears selection
    pointer('pointerdown', canvasSurface, 400, 400)
    expect(queryByRole('textbox')).toBeNull()
    expect(store.getState().selectedIds).toEqual([])
  })

  it('focuses container widget on double click and allows marquee drag to select multiple widgets inside', () => {
    const { store, container, element } = renderCanvas([
      widget('panel', { type: 'PANEL', x: 50, y: 50, width: 300, height: 200 }),
      widget('c1', { parentWidgetId: 'panel', x: 70, y: 70, width: 60, height: 40 }),
      widget('c2', { parentWidgetId: 'panel', x: 150, y: 70, width: 60, height: 40 }),
    ])

    // Double-click container focuses it
    fireEvent.doubleClick(element('panel'))
    expect(store.getState().selectedIds).toEqual(['panel'])

    // Drag the focused panel to move it
    pointer('pointerdown', element('panel'), 60, 60)
    pointer('pointermove', window, 110, 110)
    pointer('pointerup', window, 110, 110)

    // Panel and its children are moved together
    const panel = store.getState().widgets.find((w) => w.id === 'panel')!
    expect(panel.x).toBe(100)
    expect(panel.y).toBe(100)
    const c1 = store.getState().widgets.find((w) => w.id === 'c1')!
    expect(c1.x).toBe(120)
    expect(c1.y).toBe(120)

    // Clicking outside on the canvas immediately loses focus and selection
    const canvasSurface = container.querySelector('[role="region"]')!
    pointer('pointerdown', canvasSurface, 500, 500)
    expect(store.getState().selectedIds).toEqual([])
  })

  it('only selects widgets completely inside the dragged marquee box, excluding partially intersecting widgets', () => {
    const { store, container } = renderCanvas([
      // w1: fully inside the box [100, 100] -> [250, 250]
      widget('w1', { type: 'BUTTON', x: 120, y: 120, width: 60, height: 40 }),
      // w2: partially intersecting the box (extends past x=250)
      widget('w2', { type: 'BUTTON', x: 220, y: 120, width: 80, height: 40 }),
      // w3: completely outside
      widget('w3', { type: 'BUTTON', x: 300, y: 300, width: 60, height: 40 }),
    ])

    const canvasSurface = container.querySelector('[role="region"]')!
    pointer('pointerdown', canvasSurface, 100, 100)
    pointer('pointermove', window, 250, 250)
    pointer('pointerup', window, 250, 250)

    // Only w1 should be selected; w2 (partially outside) and w3 (outside) must not be selected
    expect(store.getState().selectedIds).toEqual(['w1'])
  })

  it('excludes outside widgets when dragging a marquee on an unfocused frame', () => {
    const { store, element } = renderCanvas([
      widget('frame', { type: 'FRAME', x: 50, y: 50, width: 300, height: 300 }),
      // child inside frame
      widget('inside_widget', { parentWidgetId: 'frame', x: 70, y: 70, width: 50, height: 50 }),
      // outside widget that is at a different location
      widget('outside_widget', { x: 400, y: 70, width: 50, height: 50 }),
    ])

    // Drag marquee on frame (without double click) that encompasses inside_widget
    pointer('pointerdown', element('frame'), 60, 60)
    pointer('pointermove', window, 150, 150)
    pointer('pointerup', window, 150, 150)

    expect(store.getState().selectedIds).toEqual(['inside_widget'])
    expect(store.getState().selectedIds).not.toContain('outside_widget')
  })

  it('allows focused component to be resized using its resize handles', () => {
    const { store, element } = renderCanvas([widget('motor', { type: 'MOTOR', x: 100, y: 100, width: 80, height: 60 })])

    // Double-click component to focus it
    fireEvent.doubleClick(element('motor'))
    expect(store.getState().selectedIds).toEqual(['motor'])

    // Focused component must render resize handles
    const seHandle = element('motor').querySelector('button[data-resize-handle="se"]')
    expect(seHandle).toBeTruthy()

    // Drag SE handle to resize from 80x60 to 120x90 (+40px dx, +30px dy)
    pointer('pointerdown', seHandle!, 180, 160)
    pointer('pointermove', window, 220, 190)
    pointer('pointerup', window, 220, 190)

    const updated = store.getState().widgets.find((w) => w.id === 'motor')!
    expect(updated.width).toBe(120)
    expect(updated.height).toBe(90)
  })

  it('focuses a widget when double-clicked with pointerdown in pointer mode', () => {
    const { store, element } = renderCanvas([
      widget('button', { type: 'BUTTON', x: 100, y: 100, width: 80, height: 40 }),
    ])

    // First click (tap)
    const event1 = new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 100,
      button: 0,
      detail: 1,
    })
    Object.assign(event1, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
    act(() => {
      element('button').dispatchEvent(event1)
    })
    const eventUp = new MouseEvent('pointerup', {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 100,
      button: 0,
    })
    Object.assign(eventUp, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
    act(() => {
      window.dispatchEvent(eventUp)
    })

    // Second click (double-click)
    const event2 = new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 100,
      button: 0,
      detail: 2,
    })
    Object.assign(event2, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
    act(() => {
      element('button').dispatchEvent(event2)
    })

    expect(store.getState().selectedIds).toEqual(['button'])
  })

  it('selects and moves an unselected widget in a single drag', () => {
    const { store, element } = renderCanvas([
      widget('w1', { type: 'BUTTON', x: 100, y: 100, width: 80, height: 40 }),
      widget('w2', { type: 'BUTTON', x: 300, y: 100, width: 80, height: 40 }),
    ])

    pointer('pointerdown', element('w1'), 110, 110)
    pointer('pointermove', window, 160, 140)
    pointer('pointerup', window, 160, 140)

    expect(store.getState().selectedIds).toEqual(['w1'])
    expect(store.getState().widgets.find(({ id }) => id === 'w1')).toMatchObject({ x: 150, y: 130 })
    expect(store.getState().widgets.find(({ id }) => id === 'w2')).toMatchObject({ x: 300, y: 100 })
  })

  it('draws a selection box with Ctrl+drag even when it starts on a widget', () => {
    const { store, element } = renderCanvas([
      widget('w1', { type: 'BUTTON', x: 100, y: 100, width: 80, height: 40 }),
      widget('w2', { type: 'BUTTON', x: 200, y: 100, width: 80, height: 40 }),
      widget('w3', { type: 'BUTTON', x: 350, y: 100, width: 80, height: 40 }),
    ])

    const down = new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      clientX: 100,
      clientY: 90,
      button: 0,
      ctrlKey: true,
    })
    Object.assign(down, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
    act(() => {
      element('w1').dispatchEvent(down)
    })
    pointer('pointermove', window, 300, 160)
    pointer('pointerup', window, 300, 160)

    expect([...store.getState().selectedIds].sort()).toEqual(['w1', 'w2'])
    expect(store.getState().widgets.find(({ id }) => id === 'w1')).toMatchObject({ x: 100, y: 100 })
  })

  it('marquee-selects items on top of a locked background widget', () => {
    const { store, element } = renderCanvas([
      widget('bg', { type: 'RECTANGLE', x: 50, y: 50, width: 500, height: 300, locked: true }),
      widget('w1', { type: 'BUTTON', x: 100, y: 100, width: 80, height: 40, zIndex: 1 }),
      widget('w2', { type: 'BUTTON', x: 200, y: 100, width: 80, height: 40, zIndex: 1 }),
    ])

    pointer('pointerdown', element('bg'), 80, 80)
    pointer('pointermove', window, 300, 160)
    pointer('pointerup', window, 300, 160)

    expect([...store.getState().selectedIds].sort()).toEqual(['w1', 'w2'])
  })

  it('selects a container with a single click', () => {
    const { store, element } = renderCanvas([widget('frame', { type: 'FRAME', x: 50, y: 50, width: 400, height: 300 })])

    pointer('pointerdown', element('frame'), 80, 80)
    pointer('pointerup', window, 80, 80)

    expect(store.getState().selectedIds).toEqual(['frame'])
  })

  it('marquee-selects children inside an unselected frame', () => {
    const { store, element } = renderCanvas([
      widget('frame', { type: 'FRAME', x: 50, y: 50, width: 400, height: 300 }),
      widget('c1', { parentWidgetId: 'frame', x: 100, y: 100, width: 60, height: 40 }),
      widget('c2', { parentWidgetId: 'frame', x: 200, y: 100, width: 60, height: 40 }),
    ])

    pointer('pointerdown', element('frame'), 80, 80)
    pointer('pointermove', window, 300, 160)
    pointer('pointerup', window, 300, 160)

    expect([...store.getState().selectedIds].sort()).toEqual(['c1', 'c2'])
  })

  it('selects a widget with a single click and toggles it with Shift+click', () => {
    const { store, element } = renderCanvas([
      widget('w1', { type: 'BUTTON', x: 100, y: 100, width: 80, height: 40 }),
      widget('w2', { type: 'BUTTON', x: 200, y: 100, width: 80, height: 40 }),
    ])

    pointer('pointerdown', element('w1'), 110, 110)
    pointer('pointerup', window, 110, 110)
    expect(store.getState().selectedIds).toEqual(['w1'])

    for (const type of ['pointerdown', 'pointerup']) {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: 210,
        clientY: 110,
        button: 0,
        shiftKey: true,
      })
      Object.assign(event, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
      act(() => {
        ;(type === 'pointerdown' ? element('w2') : window).dispatchEvent(event)
      })
    }
    expect([...store.getState().selectedIds].sort()).toEqual(['w1', 'w2'])
  })
})

describe('DesignerCanvas – chart legend', () => {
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

  const chart = () =>
    widget('chart', {
      type: 'REALTIME_TREND',
      width: 400,
      height: 200,
      config: {
        series: [
          { id: 's1', name: 'Nhiệt độ', color: '#2563eb' },
          { id: 's2', name: '', color: '#16a34a' },
        ],
      },
    })
  const legendItem = (container: HTMLElement, id: string) =>
    container.querySelector(`[data-chart-legend-item="${id}"]`) as HTMLElement

  it('renames a series by double-clicking its legend item, in one undo step', () => {
    const { store, container, getByRole } = renderCanvas([chart()])

    fireEvent.doubleClick(legendItem(container, 's2'))
    const input = getByRole('textbox', { name: 'Đổi tên Chuỗi 2' })
    expect(input).toHaveAttribute('placeholder', 'Chuỗi 2')
    fireEvent.change(input, { target: { value: 'Áp suất' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    const series = store.getState().widgets[0].config.series as Array<{ name: string }>
    expect(series.map((item) => item.name)).toEqual(['Nhiệt độ', 'Áp suất'])
    expect(store.getState().widgets[0].bindings ?? []).toEqual([])
    act(() => store.getState().actions.undo())
    expect((store.getState().widgets[0].config.series as Array<{ name: string }>)[1].name).toBe('')
  })

  it('moves on with Tab and cancels with Escape', () => {
    const { store, container, getByRole, queryByRole } = renderCanvas([chart()])

    fireEvent.doubleClick(legendItem(container, 's1'))
    fireEvent.change(getByRole('textbox', { name: 'Đổi tên Nhiệt độ' }), { target: { value: 'Lò 1' } })
    fireEvent.keyDown(getByRole('textbox', { name: 'Đổi tên Nhiệt độ' }), { key: 'Tab' })
    const next = getByRole('textbox', { name: 'Đổi tên Chuỗi 2' })
    fireEvent.change(next, { target: { value: 'bỏ' } })
    fireEvent.keyDown(next, { key: 'Escape' })

    expect(queryByRole('textbox', { name: /Đổi tên/ })).not.toBeInTheDocument()
    const series = store.getState().widgets[0].config.series as Array<{ name: string }>
    expect(series.map((item) => item.name)).toEqual(['Lò 1', ''])
  })

  it('selects the series in the inspector when its legend item is pressed', () => {
    const { container } = renderCanvas([chart()])
    const listener = vi.fn()
    window.addEventListener('fine-designer:focus-chart-series', listener)

    pointer('pointerdown', legendItem(container, 's2'), 10, 10)
    pointer('pointerup', window, 10, 10)

    window.removeEventListener('fine-designer:focus-chart-series', listener)
    expect(listener).toHaveBeenCalledTimes(1)
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({ widgetId: 'chart', seriesId: 's2' })
  })
})
