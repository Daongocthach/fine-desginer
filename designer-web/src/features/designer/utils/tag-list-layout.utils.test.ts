import { describe, expect, it } from 'vitest'
import { buildTagListLayout, resolveTagListRow } from './tag-list-layout.utils'

const groups = [
  { datasourceId: 'a', name: 'A', count: 2 },
  { datasourceId: 'b', name: 'B', count: 3 },
  { datasourceId: 'c', name: 'C', count: 1 },
]

describe('tag list layout', () => {
  it('places a header before the tags of each connection', () => {
    const layout = buildTagListLayout(groups, {})
    expect(layout.count).toBe(9)
    expect(layout.starts).toEqual([0, 3, 7])
    expect(resolveTagListRow(layout, 0)).toEqual({ kind: 'group', groupIndex: 0 })
    expect(resolveTagListRow(layout, 2)).toEqual({ kind: 'tag', groupIndex: 0, position: 1 })
    expect(resolveTagListRow(layout, 3)).toEqual({ kind: 'group', groupIndex: 1 })
    expect(resolveTagListRow(layout, 6)).toEqual({ kind: 'tag', groupIndex: 1, position: 2 })
    expect(resolveTagListRow(layout, 8)).toEqual({ kind: 'tag', groupIndex: 2, position: 0 })
  })

  it('hides the tags of collapsed connections', () => {
    const layout = buildTagListLayout(groups, { b: true })
    expect(layout.count).toBe(6)
    expect(resolveTagListRow(layout, 3)).toEqual({ kind: 'group', groupIndex: 1 })
    expect(resolveTagListRow(layout, 4)).toEqual({ kind: 'group', groupIndex: 2 })
    expect(resolveTagListRow(layout, 5)).toEqual({ kind: 'tag', groupIndex: 2, position: 0 })
  })
})
