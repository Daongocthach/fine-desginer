import { describe, expect, it } from 'vitest'
import {
  addDraftItem,
  canAddDraftChild,
  countDraftItems,
  moveDraftItem,
  removeDraftItem,
  updateDraftItem,
} from './nav-menu-tree.utils'

const tree = [
  { id: 'a', label: 'A' },
  {
    id: 'b',
    label: 'B',
    children: [
      { id: 'b1', label: 'B1' },
      { id: 'b2', label: 'B2' },
    ],
  },
]

describe('nav menu tree edits', () => {
  it('updates a nested item and removes undefined keys', () => {
    const next = updateDraftItem(tree, [1, 0], { label: 'X', icon: undefined })
    expect(next[1].children).toEqual([
      { id: 'b1', label: 'X' },
      { id: 'b2', label: 'B2' },
    ])
    expect(tree[1].children?.[0].label).toBe('B1')
  })

  it('moves items within their siblings only', () => {
    expect(moveDraftItem(tree, [1, 1], -1)[1].children).toEqual([
      { id: 'b2', label: 'B2' },
      { id: 'b1', label: 'B1' },
    ])
    expect(moveDraftItem(tree, [0], -1)).toEqual(tree)
  })

  it('adds and removes items', () => {
    const added = addDraftItem(tree, [0])
    expect((added[0].children as unknown[]).length).toBe(1)
    expect(addDraftItem(tree, []).length).toBe(3)
    expect(removeDraftItem(tree, [1, 0])[1].children).toEqual([{ id: 'b2', label: 'B2' }])
    expect(countDraftItems(tree)).toBe(4)
  })

  it('limits sub-items to three levels', () => {
    expect(canAddDraftChild(tree, [1])).toBe(true)
    expect(canAddDraftChild(tree, [1, 0])).toBe(true)
    expect(canAddDraftChild(tree, [1, 0, 0])).toBe(false)
  })
})
