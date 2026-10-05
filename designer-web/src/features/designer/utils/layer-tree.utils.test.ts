import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  SCREEN_ROOT_ID,
  buildLayerIndex,
  filterLayerRoots,
  flattenLayerTree,
  type LayerTreeRow,
} from './layer-tree.utils'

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

const summary = (rows: LayerTreeRow[]) =>
  rows.map((row) =>
    row.kind === 'widget'
      ? `${row.widget.id}@${row.depth}:${row.guides.join(',')}`
      : `${row.kind}${'depth' in row ? `@${row.depth}` : ''}`,
  )

describe('flattenLayerTree', () => {
  const widgets = [
    widget('Panel', { type: 'PANEL', zIndex: 2 }),
    widget('Child', { parentWidgetId: 'Panel', zIndex: 3 }),
    widget('Empty', { type: 'GROUP', parentWidgetId: 'Panel', zIndex: 4 }),
    widget('Title', { zIndex: 1 }),
  ]
  const index = buildLayerIndex(widgets)

  it('lists the screen, then widgets depth-first, front-most first, with empty-container rows', () => {
    const { rows, indexById } = flattenLayerTree(index, index.roots, new Set())
    expect(summary(rows)).toEqual(['screen', 'Panel@1:', 'Empty@2:true', 'empty@3', 'Child@2:true', 'Title@1:'])
    expect(indexById.get('Child')).toBe(4)
  })

  it('skips the children of collapsed nodes and everything under a collapsed screen', () => {
    expect(summary(flattenLayerTree(index, index.roots, new Set(['Panel'])).rows)).toEqual([
      'screen',
      'Panel@1:',
      'Title@1:',
    ])
    expect(flattenLayerTree(index, index.roots, new Set([SCREEN_ROOT_ID])).rows).toHaveLength(1)
  })

  it('keeps roots whose descendants match the search', () => {
    expect(filterLayerRoots(index, 'chi').map((item) => item.id)).toEqual(['Panel'])
    expect(filterLayerRoots(index, '  ')).toBe(index.roots)
  })

  it('renders each widget once in malformed documents', () => {
    const cyclic = buildLayerIndex([
      widget('a', { parentWidgetId: 'b' }),
      widget('b', { parentWidgetId: 'a' }),
      widget('c'),
    ])
    expect(summary(flattenLayerTree(cyclic, cyclic.roots, new Set()).rows)).toEqual(['screen', 'c@1:'])
  })
})
