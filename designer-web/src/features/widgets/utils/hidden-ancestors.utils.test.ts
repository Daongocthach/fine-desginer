import { describe, expect, it } from 'vitest'
import { hiddenDescendantIds } from './hidden-ancestors.utils'

const widgets = [
  { id: 'card', parentWidgetId: null },
  { id: 'group-a', parentWidgetId: 'card' },
  { id: 'text-a', parentWidgetId: 'group-a' },
  { id: 'group-b', parentWidgetId: 'card' },
  { id: 'text-b', parentWidgetId: 'group-b' },
  { id: 'other', parentWidgetId: null },
]

describe('hiddenDescendantIds', () => {
  it('hides the whole subtree of a hidden container', () => {
    expect([...hiddenDescendantIds(widgets, (id) => id === 'card')].sort()).toEqual([
      'group-a',
      'group-b',
      'text-a',
      'text-b',
    ])
  })

  it('hides only the children of a hidden nested container', () => {
    expect([...hiddenDescendantIds(widgets, (id) => id === 'group-b')]).toEqual(['text-b'])
  })

  it('hides nothing when no container is hidden', () => {
    expect(hiddenDescendantIds(widgets, () => false).size).toBe(0)
  })
})
