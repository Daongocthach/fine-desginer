import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import {
  fitScreen,
  MAX_SCREEN_CONTAINER_PAGES,
  isScreenContainer,
  screenContainerConfigOf,
  screenContainerTagIds,
  screenContainerTargetIds,
  selectScreenContainerPage,
} from './screen-container.utils'

const TAG_A = '11111111-1111-4111-8111-111111111111'
const TAG_B = '22222222-2222-4222-8222-222222222222'
const TAG_C = '33333333-3333-4333-8333-333333333333'

function widget(overrides: Partial<DesignerWidget> & { id: string }): DesignerWidget {
  return {
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  } as DesignerWidget
}

function bound(id: string, tagId: string): DesignerWidget {
  return widget({ id, bindings: [{ property: 'value', tagId, bindingType: 'READ' }] })
}

function container(id: string, config: Record<string, unknown>, bindingTag?: string): DesignerWidget {
  return widget({
    id,
    type: 'SCREEN_CONTAINER',
    config,
    bindings: bindingTag ? [{ property: 'page', tagId: bindingTag, bindingType: 'READ' }] : undefined,
  })
}

describe('screenContainerConfigOf', () => {
  it('reads an empty or garbage config as an empty container with the default fit', () => {
    expect(screenContainerConfigOf(undefined)).toEqual({ pages: [], fit: 'contain' })
    expect(screenContainerConfigOf('nope')).toEqual({ pages: [], fit: 'contain' })
    expect(screenContainerConfigOf({ pages: 'x', fit: 'sideways' })).toEqual({ pages: [], fit: 'contain' })
  })

  it('drops malformed pages, keeps the first duplicate and trims values', () => {
    const config = screenContainerConfigOf({
      pages: [
        null,
        { value: '', screenId: 's1' },
        { value: 'true' },
        { value: ' true ', screenId: 's1' },
        { value: 'TRUE', screenId: 's2' },
        { value: '0', screenId: 's2', label: ' Off ' },
      ],
    })
    expect(config.pages).toEqual([
      { value: 'true', screenId: 's1' },
      { value: '0', screenId: 's2', label: 'Off' },
    ])
  })

  it('keeps at most the page limit', () => {
    const pages = Array.from({ length: MAX_SCREEN_CONTAINER_PAGES + 10 }, (_, index) => ({
      value: String(index),
      screenId: `s${index}`,
    }))
    expect(screenContainerConfigOf({ pages }).pages).toHaveLength(MAX_SCREEN_CONTAINER_PAGES)
  })

  it('keeps valid tag maps and drops invalid ones', () => {
    const config = screenContainerConfigOf({
      pages: [
        { value: '1', screenId: 's1', tagMap: { [TAG_A]: TAG_B, bad: TAG_C } },
        { value: '2', screenId: 's2', tagMap: { bad: 'x' } },
      ],
    })
    expect(config.pages[0].tagMap).toEqual({ [TAG_A]: TAG_B })
    expect(config.pages[1].tagMap).toBeUndefined()
  })

  it('reads the static page, default screen and style values', () => {
    const config = screenContainerConfigOf({
      page: ' 2 ',
      defaultScreenId: 'd',
      fit: 'stretch',
      background: '#fff',
      borderWidth: Number.NaN,
      radius: 4,
    })
    expect(config).toMatchObject({ page: '2', defaultScreenId: 'd', fit: 'stretch', background: '#fff', radius: 4 })
    expect(config.borderWidth).toBeUndefined()
  })
})

describe('selectScreenContainerPage', () => {
  const config = screenContainerConfigOf({
    pages: [
      { value: 'true', screenId: 'on' },
      { value: 'false', screenId: 'off' },
      { value: '2', screenId: 'two', tagMap: { [TAG_A]: TAG_B } },
      { value: 'Run', screenId: 'run' },
    ],
    defaultScreenId: 'fallback',
  })

  it('matches booleans, and 1 and 0 against true and false', () => {
    expect(selectScreenContainerPage(config, true)).toEqual({ screenId: 'on' })
    expect(selectScreenContainerPage(config, false)).toEqual({ screenId: 'off' })
    expect(selectScreenContainerPage(config, 1)).toEqual({ screenId: 'on' })
    expect(selectScreenContainerPage(config, 0)).toEqual({ screenId: 'off' })
  })

  it('matches numbers by their text, without a trailing .0', () => {
    expect(selectScreenContainerPage(config, 2)).toEqual({ screenId: 'two', tagMap: { [TAG_A]: TAG_B } })
    expect(selectScreenContainerPage(config, 2.0)).toEqual({ screenId: 'two', tagMap: { [TAG_A]: TAG_B } })
  })

  it('does not treat the text "1" as the boolean true', () => {
    expect(selectScreenContainerPage(config, '1')).toEqual({ screenId: 'fallback' })
    expect(selectScreenContainerPage(config, 'true')).toEqual({ screenId: 'on' })
  })

  it('matches text case-insensitively and ignores surrounding spaces', () => {
    expect(selectScreenContainerPage(config, '  run ')).toEqual({ screenId: 'run' })
    expect(selectScreenContainerPage(config, 'RUN')).toEqual({ screenId: 'run' })
  })

  it('uses the default screen when no page matches', () => {
    expect(selectScreenContainerPage(config, 9)).toEqual({ screenId: 'fallback' })
    expect(selectScreenContainerPage(config, 'unknown')).toEqual({ screenId: 'fallback' })
  })

  it('returns null without a match and without a default', () => {
    const noDefault = screenContainerConfigOf({ pages: config.pages })
    expect(selectScreenContainerPage(noDefault, 9)).toBeNull()
  })

  it('falls back to the static page when the bound value is missing', () => {
    const withStatic = screenContainerConfigOf({ pages: config.pages, page: 'Run' })
    expect(selectScreenContainerPage(withStatic, undefined)).toEqual({ screenId: 'run' })
    expect(selectScreenContainerPage(withStatic, null)).toEqual({ screenId: 'run' })
    expect(selectScreenContainerPage(config, undefined)).toEqual({ screenId: 'fallback' })
  })

  it('ignores values that cannot select a page', () => {
    expect(selectScreenContainerPage(config, Number.NaN)).toEqual({ screenId: 'fallback' })
    expect(selectScreenContainerPage(config, { value: 1 })).toEqual({ screenId: 'fallback' })
    expect(selectScreenContainerPage(config, '   ')).toEqual({ screenId: 'fallback' })
  })
})

describe('isScreenContainer', () => {
  it('matches the type in any letter case', () => {
    expect(isScreenContainer({ type: 'SCREEN_CONTAINER' })).toBe(true)
    expect(isScreenContainer({ type: 'screen_container' })).toBe(true)
    expect(isScreenContainer({ type: 'PANEL' })).toBe(false)
  })
})

describe('screenContainerTargetIds', () => {
  it('lists the direct targets of the containers only', () => {
    const widgets = [
      container('c', { pages: [{ value: '1', screenId: 'a' }], defaultScreenId: 'd' }),
      bound('t', TAG_A),
    ]
    expect(screenContainerTargetIds(widgets)).toEqual(['a', 'd'])
  })
})

describe('screenContainerTagIds', () => {
  const screens: Record<string, DesignerWidget[]> = {
    a: [bound('a1', TAG_A)],
    d: [bound('d1', TAG_B)],
    nested: [container('n', { pages: [{ value: '1', screenId: 'a' }] }, TAG_C)],
  }
  const lookup = (id: string) => screens[id]

  it('collects the tags of every page and the default, not only the shown one', () => {
    const root = [container('c', { pages: [{ value: '1', screenId: 'a' }], defaultScreenId: 'd' }, TAG_C)]
    expect(screenContainerTagIds(root, lookup, { screenId: 'root' })).toEqual([TAG_A, TAG_B])
  })

  it('remaps the tags of an embedded screen with the page tag map', () => {
    const root = [container('c', { pages: [{ value: '1', screenId: 'a', tagMap: { [TAG_A]: TAG_C } }] })]
    expect(screenContainerTagIds(root, lookup, { screenId: 'root' })).toEqual([TAG_C])
  })

  it('recurses into containers of the embedded screens', () => {
    const root = [container('c', { pages: [{ value: '1', screenId: 'nested' }] })]
    expect(screenContainerTagIds(root, lookup, { screenId: 'root' })).toEqual([TAG_A, TAG_C].sort())
  })

  it('does not embed a screen already on the path (cycles)', () => {
    const cyclic = { self: [container('s', { pages: [{ value: '1', screenId: 'self' }] }), bound('x', TAG_A)] }
    const root = [container('c', { pages: [{ value: '1', screenId: 'self' }] })]
    expect(screenContainerTagIds(root, (id) => cyclic[id as 'self'], { screenId: 'root' })).toEqual([TAG_A])
    expect(screenContainerTagIds(root, (id) => cyclic[id as 'self'], { screenId: 'self' })).toEqual([])
  })

  it('stops at the nesting depth limit', () => {
    const chain: Record<string, DesignerWidget[]> = {}
    for (let level = 1; level <= 6; level++) {
      chain[`s${level}`] = [
        bound(`b${level}`, `00000000-0000-4000-8000-00000000000${level}`),
        container(`c${level}`, { pages: [{ value: '1', screenId: `s${level + 1}` }] }),
      ]
    }
    const root = [container('c0', { pages: [{ value: '1', screenId: 's1' }] })]
    const tags = screenContainerTagIds(root, (id) => chain[id], { screenId: 'root' })
    expect(tags).toEqual([
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
    ])
  })

  it('skips screens that cannot be loaded', () => {
    const root = [container('c', { pages: [{ value: '1', screenId: 'missing' }] }, TAG_C)]
    expect(screenContainerTagIds(root, () => undefined, { screenId: 'root' })).toEqual([])
  })
})

describe('fitScreen', () => {
  const screen = { width: 400, height: 200 }

  it('keeps the design size at the top-left for none', () => {
    expect(fitScreen('none', { width: 200, height: 200 }, screen)).toEqual({
      scale: { x: 1, y: 1 },
      offset: { x: 0, y: 0 },
    })
  })

  it('stretches to the frame for stretch', () => {
    expect(fitScreen('stretch', { width: 200, height: 200 }, screen)).toEqual({
      scale: { x: 0.5, y: 1 },
      offset: { x: 0, y: 0 },
    })
  })

  it('keeps the aspect ratio and centers for contain', () => {
    expect(fitScreen('contain', { width: 200, height: 200 }, screen)).toEqual({
      scale: { x: 0.5, y: 0.5 },
      offset: { x: 0, y: 50 },
    })
  })
})
