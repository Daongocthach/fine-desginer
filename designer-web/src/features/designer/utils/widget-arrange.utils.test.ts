import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { designerReducer, createInitialDesignerState } from '../stores/designer.reducer'
import {
  alignPatches,
  distributePatches,
  groupChanges,
  layerOrderPatches,
  layerPlacementPatches,
  matchSizePatches,
  movePatches,
  siblingLayerOrderPatches,
  togglePatches,
  topZIndex,
  ungroupChanges,
} from './widget-arrange.utils'

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  }
}

const byId = (patches: ReturnType<typeof movePatches>) =>
  Object.fromEntries(patches.map((item) => [item.id, item.patch]))

describe('movePatches', () => {
  it('moves descendants with their container and skips locked widgets', () => {
    const widgets = [
      widget('panel', { type: 'PANEL', x: 10, y: 10, width: 100, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 20, y: 20 }),
      widget('locked', { locked: true, x: 5, y: 5 }),
    ]
    const patches = byId(
      movePatches(
        widgets,
        new Map([
          ['panel', { x: 30, y: 40 }],
          ['locked', { x: 50, y: 50 }],
        ]),
      ),
    )
    expect(patches.panel).toEqual({ x: 30, y: 40 })
    expect(patches.child).toEqual({ x: 40, y: 50 })
    expect(patches.locked).toBeUndefined()
  })

  it('keeps 0.1 px moves and drops float noise', () => {
    const widgets = [
      widget('panel', { type: 'PANEL', x: 10.2, y: 0.1, width: 100, height: 100 }),
      widget('child', { parentWidgetId: 'panel', x: 20.2, y: 0.2 }),
    ]
    const patches = byId(movePatches(widgets, new Map([['panel', { x: 10.2 + 0.1, y: 0.1 + 0.2 }]])))
    expect(patches.panel).toEqual({ x: 10.3, y: 0.3 })
    expect(patches.child).toEqual({ x: 20.3, y: 0.4 })
  })
})

describe('alignPatches', () => {
  const widgets = [
    widget('a', { x: 10, y: 10, width: 20, height: 20 }),
    widget('b', { x: 50, y: 40, width: 40, height: 10 }),
  ]

  it('aligns several widgets to their common bounds', () => {
    expect(byId(alignPatches(widgets, ['a', 'b'], 'left', null))).toEqual({ b: { x: 10, y: 40 } })
    expect(byId(alignPatches(widgets, ['a', 'b'], 'right', null))).toEqual({ a: { x: 70, y: 10 } })
    expect(byId(alignPatches(widgets, ['a', 'b'], 'bottom', null))).toEqual({ a: { x: 10, y: 30 } })
  })

  it('aligns a single widget to the screen', () => {
    expect(byId(alignPatches(widgets, ['a'], 'hcenter', { width: 200, height: 100 }))).toEqual({ a: { x: 90, y: 10 } })
  })
})

describe('distributePatches', () => {
  it('spaces three or more widgets with equal gaps', () => {
    const widgets = [
      widget('a', { x: 0, width: 10 }),
      widget('b', { x: 15, width: 10 }),
      widget('c', { x: 90, width: 10 }),
    ]
    // Span 0..100, 30px occupied: two gaps of 35px.
    expect(byId(distributePatches(widgets, ['c', 'a', 'b'], 'horizontal'))).toEqual({ b: { x: 45, y: 0 } })
    expect(distributePatches(widgets, ['a', 'b'], 'horizontal')).toEqual([])
  })
})

describe('matchSizePatches', () => {
  it('copies the size of the first selected widget', () => {
    const widgets = [widget('a', { width: 50, height: 30 }), widget('b', { width: 10, height: 10 })]
    expect(byId(matchSizePatches(widgets, ['a', 'b'], 'width'))).toEqual({ b: { width: 50, height: 10 } })
  })
})

describe('layerOrderPatches', () => {
  const widgets = [widget('a', { zIndex: 0 }), widget('b', { zIndex: 1 }), widget('c', { zIndex: 2 })]
  const order = (patches: ReturnType<typeof layerOrderPatches>) => {
    const z = new Map(widgets.map((item) => [item.id, item.zIndex]))
    for (const item of patches) z.set(item.id, item.patch?.zIndex ?? z.get(item.id) ?? 0)
    return [...z.entries()].sort((left, right) => left[1] - right[1]).map(([id]) => id)
  }

  it('moves the selection one layer or to the ends', () => {
    expect(order(layerOrderPatches(widgets, ['a'], 'forward'))).toEqual(['b', 'a', 'c'])
    expect(order(layerOrderPatches(widgets, ['c'], 'backward'))).toEqual(['a', 'c', 'b'])
    expect(order(layerOrderPatches(widgets, ['a'], 'front'))).toEqual(['b', 'c', 'a'])
    expect(order(layerOrderPatches(widgets, ['c'], 'back'))).toEqual(['c', 'a', 'b'])
  })
})

describe('group and ungroup', () => {
  it('wraps the selection in a group and unwraps it again as one undo step each', () => {
    const widgets = [
      widget('a', { x: 10, y: 10, width: 20, height: 20, zIndex: 3 }),
      widget('b', { x: 50, y: 40, width: 20, height: 20, zIndex: 5 }),
    ]
    const changes = groupChanges(widgets, ['a', 'b'], 'screen-1', 'Group')
    expect(changes?.add?.[0]).toMatchObject({ type: 'GROUP', x: 10, y: 10, width: 60, height: 50, zIndex: 3 })

    let state = createInitialDesignerState({ screen: null, widgets })
    state = designerReducer(state, { type: 'apply-changes', changes: changes! })
    const groupId = state.selectedIds[0]
    expect(state.widgets.filter((item) => item.parentWidgetId === groupId)).toHaveLength(2)
    expect(state.past).toHaveLength(1)

    const ungroup = ungroupChanges(state.widgets, [groupId])
    state = designerReducer(state, { type: 'apply-changes', changes: ungroup! })
    expect(state.widgets.map((item) => item.id).sort()).toEqual(['a', 'b'])
    expect(state.widgets.every((item) => item.parentWidgetId === null)).toBe(true)
    expect(state.selectedIds.sort()).toEqual(['a', 'b'])
  })
})

describe('togglePatches', () => {
  it('locks all when any is unlocked and hides all when all are visible', () => {
    const widgets = [widget('a', { locked: true }), widget('b')]
    expect(togglePatches(widgets, ['a', 'b'], 'locked').map((item) => item.patch)).toEqual([
      { locked: true },
      { locked: true },
    ])
    expect(togglePatches(widgets, ['a', 'b'], 'visible').map((item) => item.patch)).toEqual([
      { visible: false },
      { visible: false },
    ])
  })
})

describe('designerReducer undo', () => {
  it('keeps the selection of widgets that still exist', () => {
    let state = createInitialDesignerState({ screen: null, widgets: [widget('a')] })
    state = designerReducer(state, { type: 'select', ids: ['a'] })
    state = designerReducer(state, { type: 'apply-changes', changes: { patches: [{ id: 'a', patch: { x: 5 } }] } })
    state = designerReducer(state, { type: 'undo' })
    expect(state.widgets[0].x).toBe(0)
    expect(state.selectedIds).toEqual(['a'])
  })
})

describe('topZIndex', () => {
  it('stacks above every widget, including a parent reordered to the front', () => {
    // After reordering, the panel's zIndex can exceed the widget count.
    const widgets = [widget('a', { zIndex: 0 }), widget('panel', { type: 'PANEL', zIndex: 7 })]
    expect(topZIndex(widgets)).toBe(8)
    expect(topZIndex(widgets)).toBeGreaterThan(widgets.length)
  })

  it('starts at 0 on an empty screen and can ignore the widget being moved', () => {
    expect(topZIndex([])).toBe(0)
    expect(topZIndex([widget('panel', { zIndex: 2 }), widget('moved', { zIndex: 9 })], 'moved')).toBe(3)
  })
})

describe('layer tree order', () => {
  /** Stack bottom-most first after applying the patches. */
  function stackAfter(widgets: DesignerWidget[], patches: ReturnType<typeof layerPlacementPatches>) {
    let state = createInitialDesignerState({ screen: { id: 's', width: 800, height: 600 }, widgets })
    state = designerReducer(state, { type: 'apply-changes', changes: { patches } })
    return {
      state,
      order: [...state.widgets].sort((left, right) => left.zIndex - right.zIndex).map((item) => item.id),
    }
  }
  // Render order bottom → top: panel, a, b, title.
  const tree = [
    widget('panel', { type: 'PANEL', zIndex: 1 }),
    widget('a', { parentWidgetId: 'panel', zIndex: 2 }),
    widget('b', { parentWidgetId: 'panel', zIndex: 3 }),
    widget('title', { zIndex: 5 }),
  ]

  it('moves a container in front of a sibling together with its children', () => {
    const { order } = stackAfter(tree, siblingLayerOrderPatches(tree, 'panel', 'forward'))
    expect(order).toEqual(['title', 'panel', 'a', 'b'])
  })

  it('steps a child among its siblings only, staying above its parent', () => {
    expect(stackAfter(tree, siblingLayerOrderPatches(tree, 'b', 'backward')).order).toEqual([
      'panel',
      'b',
      'a',
      'title',
    ])
    expect(stackAfter(tree, siblingLayerOrderPatches(tree, 'b', 'back')).order).toEqual(['panel', 'b', 'a', 'title'])
  })

  it('returns no patches at the ends of the sibling list', () => {
    expect(siblingLayerOrderPatches(tree, 'title', 'forward')).toEqual([])
    expect(siblingLayerOrderPatches(tree, 'title', 'front')).toEqual([])
    expect(siblingLayerOrderPatches(tree, 'a', 'back')).toEqual([])
  })

  it('reparents into a container in front of its children and refuses cycles', () => {
    const into = layerPlacementPatches(tree, 'title', { parentWidgetId: 'panel', edge: 'top' })
    const { state, order } = stackAfter(tree, into)
    expect(order).toEqual(['panel', 'a', 'b', 'title'])
    expect(state.widgets.find((item) => item.id === 'title')?.parentWidgetId).toBe('panel')
    expect(layerPlacementPatches(tree, 'panel', { parentWidgetId: 'a', edge: 'top' })).toEqual([])
  })

  it('is one undo step', () => {
    const { state } = stackAfter(tree, siblingLayerOrderPatches(tree, 'panel', 'front'))
    const undone = designerReducer(state, { type: 'undo' })
    expect(undone.widgets.map((item) => [item.id, item.zIndex])).toEqual(tree.map((item) => [item.id, item.zIndex]))
  })
})
