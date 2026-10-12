import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { HISTORY_LIMIT } from '../constants'
import type { DesignerScreen } from '../types'
import { createDesignerStore } from './designer.store'

const screen: DesignerScreen = { id: 'screen-1', projectId: 'project-1', name: 'Main', width: 800, height: 600 }

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 10,
    y: 10,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  }
}

function storeWith(widgets: DesignerWidget[] = [widget('a')]) {
  return createDesignerStore({ screen: { ...screen, designVersion: 3 }, widgets })
}

describe('designer store', () => {
  it('keeps every instance independent', () => {
    const first = storeWith()
    const second = storeWith()

    first.getState().actions.updateWidget('a', { x: 200 })
    first.getState().actions.select(['a'])

    expect(first.getState().widgets[0].x).toBe(200)
    expect(second.getState().widgets[0].x).toBe(10)
    expect(second.getState().selectedIds).toEqual([])
    expect(second.getState().past).toHaveLength(0)
  })

  it('undoes and redoes document changes, and a new edit clears redo', () => {
    const store = storeWith()
    const { actions } = store.getState()

    actions.updateWidget('a', { x: 50 })
    actions.updateWidget('a', { x: 90 })
    actions.undo()
    expect(store.getState().widgets[0].x).toBe(50)
    actions.undo()
    expect(store.getState().widgets[0].x).toBe(10)
    actions.redo()
    expect(store.getState().widgets[0].x).toBe(50)

    actions.updateWidget('a', { y: 70 })
    expect(store.getState().future).toHaveLength(0)
    actions.redo()
    expect(store.getState().widgets[0]).toMatchObject({ x: 50, y: 70 })
  })

  it(`keeps at most ${HISTORY_LIMIT} undo steps`, () => {
    const store = storeWith()
    const { actions } = store.getState()
    const edits = HISTORY_LIMIT + 5

    for (let step = 1; step <= edits; step += 1) actions.updateWidget('a', { x: step })
    expect(store.getState().past).toHaveLength(HISTORY_LIMIT)

    for (let step = 0; step < edits; step += 1) actions.undo()
    // The oldest five states were dropped, so undo stops at the fifth edit.
    expect(store.getState().widgets[0].x).toBe(5)
  })

  it('keeps the document dirty when a save response is for an older revision', () => {
    const store = storeWith()
    const { actions } = store.getState()

    actions.updateWidget('a', { x: 50 })
    const savedRevision = store.getState().documentRevision
    actions.markSaving(savedRevision)
    actions.updateWidget('a', { x: 60 })
    actions.markSaved(savedRevision, 4)

    expect(store.getState()).toMatchObject({ saveState: 'dirty', serverVersion: 4 })

    const latest = store.getState().documentRevision
    actions.markSaving(latest)
    actions.markSaved(latest, 5)
    expect(store.getState()).toMatchObject({ saveState: 'saved', serverVersion: 5 })
  })

  it('ignores a failed save of an older revision', () => {
    const store = storeWith()
    const { actions } = store.getState()

    actions.updateWidget('a', { x: 50 })
    const revision = store.getState().documentRevision
    actions.markSaving(revision)
    actions.updateWidget('a', { x: 60 })
    actions.markSaveError(revision, 'offline')

    expect(store.getState()).toMatchObject({ saveState: 'dirty', error: null })
  })

  it('never lets a save from before a reload mark later edits as saved', () => {
    const store = storeWith()
    const { actions } = store.getState()

    actions.updateWidget('a', { x: 50 })
    const revision = store.getState().documentRevision
    actions.markSaving(revision)
    // Reloading (e.g. another language) and editing once must not reuse the revision being saved.
    actions.load(screen, [widget('a', { x: 10 })])
    actions.updateWidget('a', { x: 20 })
    actions.markSaved(revision, 4)

    expect(store.getState().documentRevision).not.toBe(revision)
    expect(store.getState().saveState).toBe('dirty')
  })

  it('keeps popups inside the screen and unrotated', () => {
    const store = storeWith([])
    const { actions } = store.getState()

    actions.addWidget({ id: 'popup', type: 'POPUP', x: 700, y: 500, width: 2000, height: 300, rotation: 30 })
    expect(store.getState().widgets[0]).toMatchObject({ x: 0, y: 300, width: 800, height: 300, rotation: 0 })

    actions.updateWidget('popup', { x: -40, y: 900, width: 200 })
    expect(store.getState().widgets[0]).toMatchObject({ x: 0, y: 300, width: 200, height: 300 })
  })

  it('ignores document edits while locked but still allows selection', () => {
    const store = storeWith()
    const { actions } = store.getState()

    actions.setDocumentLocked(true)
    actions.updateWidget('a', { x: 300 })
    actions.removeWidgets(['a'])
    actions.select(['a'])

    expect(store.getState().widgets).toHaveLength(1)
    expect(store.getState().widgets[0].x).toBe(10)
    expect(store.getState().selectedIds).toEqual(['a'])
  })

  it('removes nested widgets together with their parent', () => {
    const store = storeWith([
      widget('panel', { type: 'PANEL' }),
      widget('child', { parentWidgetId: 'panel' }),
      widget('other'),
    ])
    const { actions } = store.getState()
    actions.select(['child', 'other'])

    actions.removeWidgets(['panel'])

    expect(store.getState().widgets.map(({ id }) => id)).toEqual(['other'])
    expect(store.getState().selectedIds).toEqual(['other'])
  })

  it('makes one undo step of an edit session and starts a new one after it ends', () => {
    const store = storeWith()
    const { actions } = store.getState()
    const group = { historyGroup: 'config:a:text' }

    for (const text of ['H', 'He', 'Hel']) actions.updateWidgetConfig('a', { text }, group)
    expect(store.getState().past).toHaveLength(1)
    // Every keystroke is still a new revision, so autosave sees it.
    expect(store.getState().documentRevision).toBe(3)

    actions.endHistoryGroup()
    actions.updateWidgetConfig('a', { text: 'Hello' }, group)
    expect(store.getState().past).toHaveLength(2)

    actions.undo()
    expect(store.getState().widgets[0].config.text).toBe('Hel')
    actions.undo()
    expect(store.getState().widgets[0].config.text).toBeUndefined()
    actions.redo()
    actions.redo()
    expect(store.getState().widgets[0].config.text).toBe('Hello')
  })

  it('ends an edit session on another kind of edit, a selection change or undo', () => {
    const store = storeWith([widget('a'), widget('b')])
    const { actions } = store.getState()
    const group = { historyGroup: 'widget:a:x' }

    actions.updateWidget('a', { x: 1 }, group)
    actions.updateWidget('a', { y: 2 })
    actions.updateWidget('a', { x: 3 }, group)
    expect(store.getState().past).toHaveLength(3)

    actions.select(['b'])
    actions.updateWidget('a', { x: 4 }, group)
    expect(store.getState().past).toHaveLength(4)

    actions.undo()
    actions.updateWidget('a', { x: 5 }, group)
    actions.updateWidget('a', { x: 6 }, group)
    expect(store.getState().past).toHaveLength(4)
    expect(store.getState().future).toHaveLength(0)
  })

  it('shares unchanged widgets between the document and its history', () => {
    const store = storeWith([widget('a'), widget('b', { bindings: [{ property: 'text', tagId: 't1' }] })])
    const { actions } = store.getState()
    const untouched = store.getState().widgets[1]

    actions.updateWidget('a', { x: 50 })
    actions.updateWidget('a', { x: 60 })

    const { past, widgets } = store.getState()
    expect(past.every((entry) => entry.widgets[1] === untouched)).toBe(true)
    expect(widgets[1]).toBe(untouched)
    // Undo still restores bindings, actions and config of the edited widget.
    actions.updateWidget('b', { bindings: [] })
    actions.undo()
    expect(store.getState().widgets[1].bindings).toEqual([{ property: 'text', tagId: 't1' }])
  })

  it('does not notify subscribers when an action changes nothing', () => {
    const store = storeWith()
    const listener = vi.fn()
    store.subscribe(listener)
    const { actions } = store.getState()

    actions.updateWidget('a', { x: 10 })
    actions.select([])
    actions.setZoom(1)
    actions.updateWidgetConfig('missing', { text: 'x' })

    expect(listener).not.toHaveBeenCalled()
  })

  it('keeps a table cell selected only while its table is the single selection', () => {
    const store = storeWith([widget('t', { type: 'TAG_TABLE' }), widget('b')])
    const { actions } = store.getState()
    actions.selectTableCell('t', 'h:c1')
    expect(store.getState()).toMatchObject({ selectedIds: ['t'], selectedCell: { widgetId: 't', key: 'h:c1' } })

    // Editing the table (e.g. a cell style) keeps the cell; undo keeps it too.
    actions.updateWidgetConfig('t', { cellStyles: { 'h:c1': { fontWeight: 700 } } })
    actions.undo()
    expect(store.getState().selectedCell).toEqual({ widgetId: 't', key: 'h:c1' })

    // Selecting the table itself (its frame) leaves the cell.
    actions.select(['t'])
    expect(store.getState().selectedCell).toBeNull()

    actions.selectTableCell('t', 'h:c1')
    actions.select(['b'])
    expect(store.getState()).toMatchObject({ selectedIds: ['b'], selectedCell: null })

    actions.selectTableCell('t', 'h:c1')
    actions.removeWidgets(['t'])
    expect(store.getState().selectedCell).toBeNull()
    actions.selectTableCell('missing', 'h:c1')
    expect(store.getState().selectedCell).toBeNull()
  })
})

describe('smart-resize pipe in the designer store', () => {
  const pipe = widget('pipe', {
    type: 'ICON',
    x: 100,
    y: 100,
    width: 120,
    height: 28,
    config: {
      iconSet: 'scada',
      symbol: 'horizontal-pipe',
      scadaResizeMode: 'stretch',
      pipeThickness: 20,
      pipeCapSize: 28,
    },
  })

  it('undoes a whole length drag in one step and keeps the pipe settings', () => {
    const store = storeWith([pipe])
    const { actions } = store.getState()
    // The canvas commits one geometry patch on pointer up.
    actions.updateWidget('pipe', { x: 100, y: 100, width: 300, height: 28 })
    expect(store.getState().past).toHaveLength(1)
    expect(store.getState().widgets[0]).toMatchObject({ width: 300, height: 28 })
    expect(store.getState().widgets[0].config).toMatchObject({ pipeThickness: 20, pipeCapSize: 28 })
    actions.undo()
    expect(store.getState().widgets[0]).toMatchObject({ width: 120, height: 28 })
    actions.redo()
    expect(store.getState().widgets[0]).toMatchObject({ width: 300 })
    expect(store.getState().widgets[0].config).toMatchObject({ scadaResizeMode: 'stretch', pipeThickness: 20 })
  })

  it('stores zone colors in the widget config and restores them with undo', () => {
    const store = storeWith([pipe])
    const { actions } = store.getState()
    actions.updateWidgetConfig('pipe', { scadaColorPrimary: '#2563eb' })
    expect(store.getState().widgets[0].config.scadaColorPrimary).toBe('#2563eb')
    actions.updateWidgetConfig('pipe', { scadaColorPrimary: undefined })
    expect(store.getState().widgets[0].config.scadaColorPrimary).toBeUndefined()
    actions.undo()
    expect(store.getState().widgets[0].config.scadaColorPrimary).toBe('#2563eb')
    actions.undo()
    expect(store.getState().widgets[0].config.scadaColorPrimary).toBeUndefined()
  })
})
