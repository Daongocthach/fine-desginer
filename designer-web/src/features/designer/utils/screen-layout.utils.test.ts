import { describe, expect, it } from 'vitest'
import type { Screen, ScreenGroup } from '@/features/screens/types'
import { buildScreenTree, planGroupPlacement, planGroupReparent, planScreenMove } from './screen-layout.utils'

const screen = (id: string, groupId: string | null, sortOrder: number): Screen =>
  ({
    id,
    projectId: 'p1',
    name: id,
    type: 'PAGE',
    width: 1920,
    height: 1080,
    isStartup: false,
    designVersion: 1,
    groupId,
    sortOrder,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }) as Screen

const group = (id: string, parentId: string | null, sortOrder: number): ScreenGroup => ({
  id,
  projectId: 'p1',
  name: id,
  parentId,
  sortOrder,
  collapsed: false,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

// Sandcore (g0) holds Set 1 (g1) and Set 2 (g2); g1 holds one screen of its own.
const groups = [group('g0', null, 1), group('g1', 'g0', 1), group('g2', 'g0', 2), group('g3', null, 2)]
const screens = [screen('a', null, 1), screen('b', 'g1', 1), screen('c', 'g1', 2), screen('d', 'g2', 1)]

describe('buildScreenTree', () => {
  it('nests child groups under their parent and counts screens of the subtree', () => {
    const tree = buildScreenTree(screens, groups)
    expect(tree.roots.map((node) => node.group.id)).toEqual(['g0', 'g3'])
    const sandcore = tree.roots[0]
    expect(sandcore.children.map((node) => node.group.id)).toEqual(['g1', 'g2'])
    expect(sandcore.totalScreens).toBe(3)
    expect(sandcore.children[0].screens.map((s) => s.id)).toEqual(['b', 'c'])
    expect(tree.ungrouped.map((s) => s.id)).toEqual(['a'])
  })

  it('shows a group with a missing parent at top level', () => {
    const tree = buildScreenTree([], [group('x', 'gone', 1)])
    expect(tree.roots.map((node) => node.group.id)).toEqual(['x'])
  })
})

describe('planScreenMove', () => {
  it('moves a screen into an empty group', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planScreenMove(tree, 'a', { groupId: 'g3', beforeScreenId: null, parentGroupId: 'g3' })
    expect(plan?.screens).toContainEqual({ id: 'a', groupId: 'g3', sortOrder: 1 })
  })

  it('moves a screen into a nested group before another screen', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planScreenMove(tree, 'a', { groupId: 'g2', beforeScreenId: 'd' })
    const inG2 = plan?.screens.filter((s) => s.groupId === 'g2').sort((x, y) => x.sortOrder - y.sortOrder)
    expect(inG2?.map((s) => s.id)).toEqual(['a', 'd'])
  })

  it('moves a screen out of its group to the ungrouped list', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planScreenMove(tree, 'c', { groupId: null, beforeScreenId: null })
    expect(plan?.screens.find((s) => s.id === 'c')).toEqual({ id: 'c', groupId: null, sortOrder: 2 })
  })

  it('returns null when a screen is dropped before itself', () => {
    const tree = buildScreenTree(screens, groups)
    expect(planScreenMove(tree, 'a', { groupId: null, beforeScreenId: 'a' })).toBeNull()
  })
})

describe('planGroupPlacement', () => {
  it('moves a group before a sibling inside the same parent', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planGroupPlacement(tree, 'g2', 'g0', 'g1')
    const children = plan?.groups.filter((g) => g.parentId === 'g0').sort((x, y) => x.sortOrder - y.sortOrder)
    expect(children?.map((g) => g.id)).toEqual(['g2', 'g1'])
  })

  it('moves a group before a sibling of another parent', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planGroupPlacement(tree, 'g3', null, 'g0')
    const roots = plan?.groups.filter((g) => g.parentId === null).sort((x, y) => x.sortOrder - y.sortOrder)
    expect(roots?.map((g) => g.id)).toEqual(['g3', 'g0'])
  })

  it('refuses to place a group before itself', () => {
    const tree = buildScreenTree(screens, groups)
    expect(planGroupPlacement(tree, 'g2', 'g0', 'g2')).toBeNull()
  })
})

describe('planGroupReparent', () => {
  it('nests a top-level group inside another group as its last child', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planGroupReparent(tree, 'g3', 'g1')
    expect(plan?.groups.find((g) => g.id === 'g3')).toEqual({ id: 'g3', parentId: 'g1', sortOrder: 1 })
  })

  it('moves a nested group back to the top level', () => {
    const tree = buildScreenTree(screens, groups)
    const plan = planGroupReparent(tree, 'g1', null)
    expect(plan?.groups.find((g) => g.id === 'g1')?.parentId).toBeNull()
  })

  it('refuses to nest a group into itself or into its own descendant', () => {
    const tree = buildScreenTree(screens, groups)
    expect(planGroupReparent(tree, 'g0', 'g0')).toBeNull()
    expect(planGroupReparent(tree, 'g0', 'g1')).toBeNull()
  })
})
