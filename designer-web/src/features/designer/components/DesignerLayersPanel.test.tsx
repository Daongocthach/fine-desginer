import { act, fireEvent, render, screen as view, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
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

function renderLayers(widgets: DesignerWidget[]) {
  let store!: DesignerStoreApi
  function Grab() {
    store = useDesignerStoreApi()
    return null
  }
  render(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 }, widgets }}>
      <Grab />
      <DesignerLayersPanel />
    </DesignerProvider>,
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
})
