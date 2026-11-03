import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { layoutTemplateSize, type LayoutTemplateKey } from '../constants/layout-templates.constants'
import { createInitialDesignerState, designerReducer } from '../stores/designer.reducer'
import { buildLayoutTemplate } from './layout-templates.utils'
import { instantiateSymbol } from './symbol.utils'

const screen = { id: 's', width: 1680, height: 945 }
const template = (key: LayoutTemplateKey) =>
  instantiateSymbol(
    buildLayoutTemplate(key, i18n.t, layoutTemplateSize(key, screen), 'dark'),
    { x: 0, y: 0 },
    screen.id,
    1,
  )
const initial = () => createInitialDesignerState({ screen, widgets: [] })

describe('template header insets', () => {
  it('insets the left sidebar in either insertion order', () => {
    for (const order of [
      ['appHeader', 'leftSidebar'],
      ['leftSidebar', 'appHeader'],
    ] as const) {
      let state = initial()
      for (const item of order) {
        state = designerReducer(state, { type: 'apply-changes', changes: { add: template(item) } })
      }
      const header = state.widgets.find((widget) => widget.name === 'App header')!
      const sidebar = state.widgets.find((widget) => widget.name === 'Sidebar')!
      expect(sidebar.y).toBe(header.y + header.height)
      expect(sidebar.y + sidebar.height).toBe(screen.height)
      expect(sidebar.x).toBe(0)
      const undone = designerReducer(state, { type: 'undo' })
      expect(undone.widgets).toHaveLength(template(order[0]).length)
      expect(designerReducer(undone, { type: 'redo' }).widgets).toEqual(state.widgets)
    }
  })
  it('follows header resizes and keeps the sidebar in place when the header is removed', () => {
    let state = designerReducer(initial(), {
      type: 'apply-changes',
      changes: {
        add: [...template('appHeader'), ...template('leftSidebar')],
      },
    })
    const header = state.widgets.find((widget) => widget.name === 'App header')!
    state = designerReducer(state, { type: 'update-widget', id: header.id, patch: { height: 150 } })
    expect(state.widgets.filter((widget) => widget.name === 'Sidebar').map((widget) => widget.y)).toEqual([150])
    const sidebars = state.widgets.filter((widget) => widget.name === 'Sidebar')
    for (const sidebar of sidebars) {
      const first = state.widgets.find(
        (widget) => widget.parentWidgetId === sidebar.id && widget.name === 'navOverview',
      )!
      expect(first.y).toBe(sidebar.y + 12)
    }
    state = designerReducer(state, { type: 'remove-widgets', ids: [header.id] })
    expect(state.widgets.filter((widget) => widget.name === 'Sidebar').map((widget) => widget.y)).toEqual([150])
  })
  it('inserts the app frame as two parts that can be deleted one by one', () => {
    let state = designerReducer(initial(), { type: 'apply-changes', changes: { add: template('appShell') } })
    const roots = state.widgets.filter((widget) => !widget.parentWidgetId)
    expect(roots.map((widget) => widget.config.layoutTemplateKey)).toEqual(['appHeader', 'leftSidebar'])
    const [header, left] = roots
    expect([left.x, left.y]).toEqual([0, header.height])

    state = designerReducer(state, { type: 'remove-widgets', ids: [header.id] })
    expect(state.widgets.find((widget) => widget.id === left.id)?.y).toBe(header.height)
    state = designerReducer(state, { type: 'remove-widgets', ids: [left.id] })
    expect(state.widgets).toEqual([])
  })
  it('builds the light mode frame with a white chrome and the dark-lettered logo', () => {
    const widgets = template('appShellLight')
    const roots = widgets.filter((widget) => !widget.parentWidgetId)
    expect(roots.map((widget) => widget.config?.layoutTemplateKey)).toEqual(['appHeader', 'leftSidebar'])
    for (const root of roots) expect(root.config).toMatchObject({ background: '#ffffff', borderWidth: 1 })
    expect(widgets.find((widget) => widget.type === 'IMAGE')?.config?.src).toBe(
      '/images/finepro-automation-logo-light.png',
    )
    expect(widgets.find((widget) => widget.name === 'Title')?.config?.color).toBe('#0f172a')
  })
  it('recognizes previously inserted templates without metadata', () => {
    const widgets = [...template('appHeader'), ...template('leftSidebar')].map((widget) => {
      const config = { ...widget.config }
      delete config.layoutTemplateKey
      return { ...widget, config }
    })
    const state = designerReducer(initial(), { type: 'apply-changes', changes: { add: widgets } })
    const header = state.widgets.find((widget) => widget.name === 'App header')!
    expect(state.widgets.find((widget) => widget.name === 'Sidebar')?.y).toBe(header.height)
  })
  it('preserves user resized height when layoutItem.height is fixed', () => {
    let state = designerReducer(initial(), {
      type: 'apply-changes',
      changes: {
        add: [...template('appHeader'), ...template('leftSidebar')],
      },
    })
    const header = state.widgets.find((widget) => widget.name === 'App header')!
    const sidebar = state.widgets.find((widget) => widget.name === 'Sidebar')!
    expect(sidebar.height).toBe(screen.height - header.height)

    // User manually resizes sidebar height to 500px (Canvas sets layoutItem.height = 'fixed')
    state = designerReducer(state, {
      type: 'apply-changes',
      changes: {
        patches: [
          {
            id: sidebar.id,
            patch: { height: 500 },
            config: { layoutItem: { width: 'fixed', height: 'fixed' } },
          },
        ],
      },
    })
    const resizedSidebar = state.widgets.find((widget) => widget.id === sidebar.id)!
    expect(resizedSidebar.height).toBe(500)
    expect(resizedSidebar.y).toBe(header.height)

    // Moving or updating header should still respect the resized sidebar height
    state = designerReducer(state, { type: 'update-widget', id: header.id, patch: { height: 120 } })
    const updatedSidebar = state.widgets.find((widget) => widget.id === sidebar.id)!
    expect(updatedSidebar.height).toBe(500)
    expect(updatedSidebar.y).toBe(120)
  })
})
