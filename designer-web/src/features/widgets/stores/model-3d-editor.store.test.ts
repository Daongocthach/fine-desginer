import { beforeEach, describe, expect, it } from 'vitest'
import { selectionOf, useModel3DEditorStore } from './model-3d-editor.store'

describe('useModel3DEditorStore', () => {
  beforeEach(() => useModel3DEditorStore.setState({ selection: null, pendingPivot: null }))

  it('selects a part of one widget and starts it at rest', () => {
    const store = useModel3DEditorStore.getState()
    store.select('w1', '0/1')
    store.setTest('w1', { angle: 30, move: 0 })
    store.setTest('w2', { angle: 90, move: 0 }) // another widget: ignored
    expect(selectionOf(useModel3DEditorStore.getState(), 'w1')).toMatchObject({ key: '0/1', test: { angle: 30 } })
    expect(selectionOf(useModel3DEditorStore.getState(), 'w2')).toBeNull()
    store.select('w1', '2')
    expect(selectionOf(useModel3DEditorStore.getState(), 'w1')?.test).toEqual({ angle: 0, move: 0 })
  })

  it('hands a picked joint origin to the Data tab and ends picking', () => {
    const store = useModel3DEditorStore.getState()
    store.setPicking('w1', 'pivot') // nothing selected: no picking
    expect(useModel3DEditorStore.getState().selection).toBeNull()
    store.select('w1', '0')
    store.setPicking('w1', 'pivot')
    store.pickPivot('w1', [1, 2, 3])
    const state = useModel3DEditorStore.getState()
    expect(state.selection?.picking).toBe(false)
    expect(state.pendingPivot).toEqual({ widgetId: 'w1', key: '0', point: [1, 2, 3] })
  })

  it('adds and removes parts with Ctrl/Shift-click, the last one stays primary', () => {
    const store = useModel3DEditorStore.getState()
    store.select('w1', '0/1')
    store.toggleSelect('w1', '0/2')
    expect(selectionOf(useModel3DEditorStore.getState(), 'w1')).toMatchObject({ key: '0/2', keys: ['0/1', '0/2'] })
    store.toggleSelect('w1', '0/2')
    expect(selectionOf(useModel3DEditorStore.getState(), 'w1')).toMatchObject({ key: '0/1', keys: ['0/1'] })
    store.select('w1', null)
    expect(selectionOf(useModel3DEditorStore.getState(), 'w1')?.keys).toEqual([])
  })
})
