import { describe, expect, it } from 'vitest'
import {
  isNavMenuItemOpen,
  MAX_NAV_MENU_ITEMS,
  NAV_MENU_DEFAULT_STYLE,
  navMenuActivePath,
  navMenuConfigOf,
  navMenuItemState,
  navMenuTargetIds,
} from './nav-menu.utils'

const items = [
  { id: 'plant', label: 'Plant', targetScreenId: 's-plant' },
  {
    id: 'w9',
    label: 'Workshop 9',
    targetScreenId: 's-w9',
    expand: 'always',
    children: [
      {
        id: 'alu',
        label: 'Aluminium',
        targetScreenId: 's-alu',
        children: [{ id: 'ac1', label: 'AC Set 1', targetScreenId: 's-ac1' }],
      },
    ],
  },
  { id: 'sec', label: 'Security', targetScreenId: 's-sec', dividerBefore: true },
]

describe('navMenuConfigOf', () => {
  it('reads items and falls back to the default style', () => {
    const config = navMenuConfigOf({ items, itemHeight: 500, textColor: '#fff' })
    expect(config.items.map((item) => item.id)).toEqual(['plant', 'w9', 'sec'])
    expect(config.items[1].expand).toBe('always')
    expect(config.items[1].children[0].children[0].targetScreenId).toBe('s-ac1')
    expect(config.items[2].dividerBefore).toBe(true)
    expect(config.itemHeight).toBe(120)
    expect(config.textColor).toBe('#fff')
    expect(config.activeIndicatorColor).toBe(NAV_MENU_DEFAULT_STYLE.activeIndicatorColor)
  })

  it('drops malformed items, deduplicates ids, caps depth and count', () => {
    const deep = { id: 'a', children: [{ id: 'b', children: [{ id: 'c', children: [{ id: 'd' }] }] }] }
    const config = navMenuConfigOf({ items: [null, 'x', deep, { id: 'a' }] })
    expect(config.items.map((item) => item.id)).toEqual(['a', 'a-dup'])
    expect(config.items[0].children[0].children[0].children).toEqual([])
    const many = Array.from({ length: MAX_NAV_MENU_ITEMS + 5 }, (_, index) => ({ id: `i${index}` }))
    expect(navMenuConfigOf({ items: many }).items).toHaveLength(MAX_NAV_MENU_ITEMS)
  })
})

describe('active path', () => {
  const config = navMenuConfigOf({ items })

  it('runs from the top item to the item of the shown screen', () => {
    expect(navMenuActivePath(config.items, 's-ac1')).toEqual(['w9', 'alu', 'ac1'])
    expect(navMenuActivePath(config.items, 's-plant')).toEqual(['plant'])
    expect(navMenuActivePath(config.items, 'other')).toEqual([])
    expect(navMenuActivePath(config.items, undefined)).toEqual([])
  })

  it('marks the current item and its parents', () => {
    const path = ['w9', 'alu', 'ac1']
    expect(navMenuItemState('ac1', path)).toBe('current')
    expect(navMenuItemState('w9', path)).toBe('parent')
    expect(navMenuItemState('plant', path)).toBe('none')
  })

  it('opens always-open branches, branches on the path, and toggled ones', () => {
    const [, w9] = config.items
    const alu = w9.children[0]
    expect(isNavMenuItemOpen(w9, [])).toBe(true)
    expect(isNavMenuItemOpen(alu, [])).toBe(false)
    expect(isNavMenuItemOpen(alu, ['w9', 'alu'])).toBe(true)
    expect(isNavMenuItemOpen(alu, [], { alu: true })).toBe(true)
    expect(isNavMenuItemOpen(alu, ['w9', 'alu'], { alu: false })).toBe(false)
    expect(isNavMenuItemOpen(config.items[0], ['plant'])).toBe(false)
  })

  it('lists every target screen', () => {
    expect(navMenuTargetIds(config.items).sort()).toEqual(['s-ac1', 's-alu', 's-plant', 's-sec', 's-w9'])
  })
})
