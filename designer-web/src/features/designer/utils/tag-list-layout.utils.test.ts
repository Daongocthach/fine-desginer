import { describe, expect, it } from 'vitest'
import { buildTagTree } from './tag-folders.utils'
import { buildTagListLayout, findTagRow, folderStateKey, resolveTagListRow, tagFolderOf } from './tag-list-layout.utils'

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
    expect(resolveTagListRow(layout, 2)).toEqual({ kind: 'tag', groupIndex: 0, position: 1, depth: 0 })
    expect(resolveTagListRow(layout, 3)).toEqual({ kind: 'group', groupIndex: 1 })
    expect(resolveTagListRow(layout, 6)).toEqual({ kind: 'tag', groupIndex: 1, position: 2, depth: 0 })
    expect(resolveTagListRow(layout, 8)).toEqual({ kind: 'tag', groupIndex: 2, position: 0, depth: 0 })
  })

  it('hides the tags of collapsed connections', () => {
    const layout = buildTagListLayout(groups, { b: true })
    expect(layout.count).toBe(6)
    expect(resolveTagListRow(layout, 3)).toEqual({ kind: 'group', groupIndex: 1 })
    expect(resolveTagListRow(layout, 4)).toEqual({ kind: 'group', groupIndex: 2 })
    expect(resolveTagListRow(layout, 5)).toEqual({ kind: 'tag', groupIndex: 2, position: 0, depth: 0 })
  })

  it('shows a loaded connection as folders that start closed', () => {
    // b: SET1Applied, SET1Mold, token
    const tree = buildTagTree(['SET1Applied', 'SET1Mold', 'token'])!
    const layout = buildTagListLayout(groups, {}, { trees: new Map([['b', tree]]) })
    // a: header + 2 tags, b: header + folder + token, c: header + 1 tag
    expect(layout.count).toBe(8)
    expect(resolveTagListRow(layout, 4)).toEqual({
      kind: 'folder',
      groupIndex: 1,
      key: 'set1',
      name: 'SET1',
      count: 2,
      open: false,
    })
    expect(resolveTagListRow(layout, 5)).toEqual({ kind: 'tag', groupIndex: 1, position: 2, label: 'token', depth: 0 })
    expect(findTagRow(layout, 1, 0, {})).toBe(-1)
    expect(tagFolderOf(tree, 0)).toBe('set1')

    const open = buildTagListLayout(groups, {}, {
      trees: new Map([['b', tree]]),
      openFolders: { [folderStateKey('b', 'set1')]: true },
    })
    expect(open.count).toBe(10)
    expect(resolveTagListRow(open, 5)).toEqual({ kind: 'tag', groupIndex: 1, position: 0, label: 'Applied', depth: 1 })
    expect(findTagRow(open, 1, 1, {})).toBe(6)
  })

  it('drops the header of a single listed source', () => {
    const layout = buildTagListLayout([groups[1]], { b: true }, { hideSingleHeader: true })
    // Without a header the group cannot stay folded.
    expect(layout.count).toBe(3)
    expect(resolveTagListRow(layout, 0)).toEqual({ kind: 'tag', groupIndex: 0, position: 0, depth: 0 })
    expect(findTagRow(layout, 0, 2, { b: true })).toBe(2)
  })
})
