import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen as view, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { createTestQueryClient } from '@/test/render'
import { DesignerProvider, useDesignerStoreApi, type DesignerStoreApi } from '../stores/designer.store'
import { DesignerLayersPanel } from './DesignerLayersPanel'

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

function renderLayers(widgets: DesignerWidget[], onZoomToWidget?: (widgetId: string) => void) {
  let store!: DesignerStoreApi
  function Grab() {
    store = useDesignerStoreApi()
    return null
  }
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 }, widgets }}>
        <Grab />
        <DesignerLayersPanel onZoomToWidget={onZoomToWidget} />
      </DesignerProvider>
    </QueryClientProvider>,
  )
  return () => store
}

describe('DesignerLayersPanel', () => {
  const widgets = [
    widget('Panel', { type: 'PANEL', zIndex: 1 }),
    widget('Pump label', { parentWidgetId: 'Panel', zIndex: 2 }),
    widget('Valve', { parentWidgetId: 'Panel', zIndex: 3 }),
    widget('Title'),
  ]

  it('nests children under their parent, front-most first', () => {
    renderLayers(widgets)
    const names = view.getAllByRole('button', { pressed: false }).map((button) => button.textContent)
    expect(names).toEqual(['Panel', 'Valve', 'Pump label', 'Title'])
  })

  it('keeps a parent whose child matches the search and hides other roots', () => {
    renderLayers(widgets)
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'pump' } })

    expect(view.getByRole('button', { name: 'Panel' })).toBeInTheDocument()
    expect(view.getByRole('button', { name: 'Pump label' })).toBeInTheDocument()
    expect(view.queryByRole('button', { name: 'Title' })).not.toBeInTheDocument()
  })

  it('selects a layer from the keyboard-accessible row button', () => {
    const store = renderLayers(widgets)
    fireEvent.click(view.getByRole('button', { name: 'Valve' }))

    expect(store().getState().selectedIds).toEqual(['Valve'])
    expect(view.getByRole('button', { name: 'Valve' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('reorders the selected layer among its siblings and undoes it in one step', () => {
    const store = renderLayers(widgets)
    expect(view.queryByRole('toolbar')).not.toBeInTheDocument()
    fireEvent.click(view.getByRole('button', { name: 'Valve' }))
    const toolbar = view.getByRole('toolbar', { name: 'Thứ tự lớp của Valve' })
    // Valve is already the front-most child of Panel.
    expect(within(toolbar).getByRole('button', { name: 'Đưa lên đầu' })).toBeDisabled()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Đưa xuống một lớp' }))
    const names = () => view.getAllByRole('button', { pressed: false }).map((button) => button.textContent)
    expect(names()).toEqual(['Panel', 'Pump label', 'Title'])
    const zOf = (id: string) =>
      store()
        .getState()
        .widgets.find((item) => item.id === id)?.zIndex ?? -1
    // Children stay above their parent.
    expect(Math.min(zOf('Valve'), zOf('Pump label'))).toBeGreaterThan(zOf('Panel'))
    act(() => store().getState().actions.undo())
    expect(zOf('Valve')).toBe(3)
    expect(zOf('Pump label')).toBe(2)
  })

  it('brings a container to the front together with its children', () => {
    const store = renderLayers(widgets)
    fireEvent.click(view.getByRole('button', { name: 'Title' }))
    fireEvent.click(view.getByRole('button', { name: 'Đưa lên đầu' }))
    const zOf = (id: string) =>
      store()
        .getState()
        .widgets.find((item) => item.id === id)?.zIndex ?? -1
    expect(zOf('Title')).toBeGreaterThan(zOf('Valve'))
    fireEvent.click(view.getByRole('button', { name: 'Panel' }))
    fireEvent.click(view.getByRole('button', { name: 'Đưa lên đầu' }))
    expect(zOf('Panel')).toBeGreaterThan(zOf('Title'))
    expect(Math.min(zOf('Valve'), zOf('Pump label'))).toBeGreaterThan(zOf('Panel'))
  })

  it('does not hang on a parent cycle', () => {
    renderLayers([widget('a', { parentWidgetId: 'b' }), widget('b', { parentWidgetId: 'a' }), widget('c')])
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'zzz' } })
    expect(view.queryByRole('button', { name: 'c' })).not.toBeInTheDocument()
  })

  it('calls onZoomToWidget when clicking a layer', () => {
    const onZoom = vi.fn()
    renderLayers(widgets, onZoom)
    fireEvent.click(view.getByRole('button', { name: 'Valve' }))
    expect(onZoom).toHaveBeenCalledWith('Valve')
  })

  it('mounts only the rows in view for a screen with thousands of widgets', () => {
    const many = Array.from({ length: 5_000 }, (_, index) => widget(`W${index}`, { zIndex: 5_000 - index }))
    const store = renderLayers(many)
    expect(view.getByRole('button', { name: 'W0' })).toBeInTheDocument()
    expect(view.queryByRole('button', { name: 'W4999' })).not.toBeInTheDocument()
    expect(view.getAllByRole('button', { pressed: false }).length).toBeLessThan(60)

    // Selecting a widget far down (e.g. on the canvas) scrolls its row into the window.
    act(() => store().getState().actions.select(['W4000']))
    expect(view.getByRole('button', { name: 'W4000' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('auto-expands a collapsed parent when child widget is selected in store', () => {
    const store = renderLayers(widgets)
    // Collapse the parent 'Panel'
    fireEvent.click(view.getByRole('button', { name: 'Thu gọn nhóm' }))
    expect(view.queryByRole('button', { name: 'Valve' })).not.toBeInTheDocument()

    // Select the child 'Valve' in the store
    act(() => {
      store().getState().actions.select(['Valve'])
    })

    // Now Valve should be rendered and visible
    expect(view.getByRole('button', { name: 'Valve' })).toBeInTheDocument()
  })
})

describe('DesignerLayersPanel row actions', () => {
  it('renames a layer in place: Enter saves, Escape cancels', () => {
    const store = renderLayers([widget('Title'), widget('Other', { zIndex: 1 })])
    fireEvent.doubleClick(view.getByRole('button', { name: 'Title' }))
    const input = view.getByRole('textbox', { name: 'Tên widget' })
    fireEvent.change(input, { target: { value: 'Header' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'Title')?.name,
    ).toBe('Header')

    fireEvent.doubleClick(view.getByRole('button', { name: 'Other' }))
    const second = view.getByRole('textbox', { name: 'Tên widget' })
    fireEvent.change(second, { target: { value: 'Nope' } })
    fireEvent.keyDown(second, { key: 'Escape' })
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'Other')?.name,
    ).toBe('Other')
  })

  it('selects the row and opens its menu on right click', async () => {
    const store = renderLayers([widget('Title')])
    fireEvent.contextMenu(view.getByRole('button', { name: 'Title' }))
    expect(store().getState().selectedIds).toEqual(['Title'])
    expect(await view.findByRole('menuitem', { name: /Nhân bản/ })).toBeInTheDocument()
    expect(view.getByRole('menuitem', { name: /Đổi tên/ })).toBeInTheDocument()
  })

  it('displays clean widget name without uppercase type prefix and shows only 3-dot button', () => {
    renderLayers([widget('w1', { name: 'REALTIME_TREND  Xu hướng nhiệt độ' })])
    // The clean name should be displayed without the REALTIME_TREND prefix
    expect(view.getByRole('button', { name: 'Xu hướng nhiệt độ' })).toBeInTheDocument()
    // The row contains only 3-dot menu button on the right
    expect(view.getByRole('button', { name: 'Thao tác với Xu hướng nhiệt độ' })).toBeInTheDocument()
    expect(view.queryByRole('button', { name: /Ẩn|Hiện|Khóa|Mở khóa/ })).not.toBeInTheDocument()
  })

  it('does not open rename on standard shortcuts like Ctrl/Cmd+C, but opens on F2', () => {
    renderLayers([widget('Title')])
    const rowButton = view.getByRole('button', { name: 'Title' })

    // Pressing 'c' or 'Control' or 'Meta' does NOT trigger rename
    fireEvent.keyDown(rowButton, { key: 'c', ctrlKey: true })
    expect(view.queryByRole('textbox', { name: 'Tên widget' })).not.toBeInTheDocument()

    fireEvent.keyDown(rowButton, { key: 'Control' })
    expect(view.queryByRole('textbox', { name: 'Tên widget' })).not.toBeInTheDocument()

    // Pressing F2 does trigger rename
    fireEvent.keyDown(rowButton, { key: 'F2' })
    expect(view.getByRole('textbox', { name: 'Tên widget' })).toBeInTheDocument()
  })

  it('saves and closes rename on outside pointerdown click', () => {
    const store = renderLayers([widget('Title')])
    fireEvent.doubleClick(view.getByRole('button', { name: 'Title' }))
    const input = view.getByRole('textbox', { name: 'Tên widget' })
    fireEvent.change(input, { target: { value: 'Renamed' } })

    // Simulate clicking outside anywhere on document
    fireEvent.pointerDown(document.body)
    expect(view.queryByRole('textbox', { name: 'Tên widget' })).not.toBeInTheDocument()
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'Title')?.name,
    ).toBe('Renamed')
  })

  it('cancels rename when selecting another widget', () => {
    const store = renderLayers([widget('Title'), widget('Other', { zIndex: 1 })])
    fireEvent.doubleClick(view.getByRole('button', { name: 'Title' }))
    expect(view.getByRole('textbox', { name: 'Tên widget' })).toBeInTheDocument()

    // Change selection in store
    act(() => store().getState().actions.select(['Other']))
    expect(view.queryByRole('textbox', { name: 'Tên widget' })).not.toBeInTheDocument()
  })
})
