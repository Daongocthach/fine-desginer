import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import {
  popupContentTagIds,
  popupTagMapOf,
  popupTagMapRequests,
  remapTagIds,
} from './popup-params.utils'

const P101_RUN = '11111111-1111-4111-8111-111111111111'
const P101_SPEED = '22222222-2222-4222-8222-222222222222'
const P102_RUN = '33333333-3333-4333-8333-333333333333'
const P102_SPEED = '44444444-4444-4444-8444-444444444444'
const POPUP_SCREEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function widget(partial: Partial<DesignerWidget> & { id: string }): DesignerWidget {
  return { type: 'TEXT', x: 0, y: 0, width: 10, height: 10, rotation: 0, zIndex: 0, config: {}, ...partial }
}

const widgets: DesignerWidget[] = [
  widget({
    id: 'run',
    bindings: [{ property: 'value', tagId: P101_RUN, bindingType: 'READ' }],
  }),
  widget({
    id: 'speed',
    parentWidgetId: 'run',
    actions: [{ event: 'CLICK', action: 'WRITE_TAG', target: P101_SPEED, config: { mode: 'set', value: 1 } }],
  }),
  widget({ id: 'outside', bindings: [{ property: 'value', tagId: P101_RUN, bindingType: 'READ' }] }),
]

describe('popupTagMapOf', () => {
  it('keeps uuid pairs only and lower-cases them', () => {
    expect(
      popupTagMapOf({ tagMap: { [P101_RUN.toUpperCase()]: P102_RUN, bad: P102_SPEED, [P101_SPEED]: P101_SPEED } }),
    ).toEqual({ [P101_RUN]: P102_RUN })
    expect(popupTagMapOf({ tagMap: [] })).toBeUndefined()
    expect(popupTagMapOf(undefined)).toBeUndefined()
  })
})

describe('remapTagIds', () => {
  it('replaces every occurrence and keeps the same object when nothing matches', () => {
    const source = { a: P101_RUN, b: [`{{tag:${P101_SPEED}}}`] }
    expect(remapTagIds(source, { [P101_RUN]: P102_RUN, [P101_SPEED]: P102_SPEED })).toEqual({
      a: P102_RUN,
      b: [`{{tag:${P102_SPEED}}}`],
    })
    expect(remapTagIds(source, { [P102_RUN]: P101_RUN })).toBe(source)
  })
})

describe('popup screen tag remapping', () => {
  it('remaps all widgets of the destination screen without changing its draft', () => {
    const shown = remapTagIds(widgets, { [P101_RUN]: P102_RUN, [P101_SPEED]: P102_SPEED })
    expect(shown.find((item) => item.id === 'run')?.bindings?.[0].tagId).toBe(P102_RUN)
    expect(shown.find((item) => item.id === 'speed')?.actions?.[0].target).toBe(P102_SPEED)
    expect(shown.find((item) => item.id === 'outside')?.bindings?.[0].tagId).toBe(P102_RUN)
    expect(widgets.find((item) => item.id === 'run')?.bindings?.[0].tagId).toBe(P101_RUN)
    expect(remapTagIds(widgets, {})).toBe(widgets)
  })
})

describe('popupContentTagIds / popupTagMapRequests', () => {
  it('lists the tags a popup uses and the maps its openers pass', () => {
    expect(popupContentTagIds(widgets, new Set([P101_RUN, P101_SPEED]))).toEqual([P101_RUN, P101_SPEED])
    expect(
      popupTagMapRequests([
        { event: 'CLICK', action: 'OPEN_POPUP', target: POPUP_SCREEN, config: { tagMap: { [P101_RUN]: P102_RUN } } },
        { event: 'CLICK', action: 'OPEN_POPUP', target: POPUP_SCREEN },
      ]),
    ).toEqual([{ target: POPUP_SCREEN, tagMap: { [P101_RUN]: P102_RUN } }])
  })
})

describe('OPEN_POPUP with parameters', () => {
  it('passes its tag map to the popup opener', async () => {
    const { executeEventAction } = await import('./execute-action.utils')
    const opened: unknown[][] = []
    await executeEventAction(
      { event: 'CLICK', action: 'OPEN_POPUP', target: POPUP_SCREEN, config: { tagMap: { [P101_RUN]: P102_RUN } } },
      'CLICK',
      {},
      { host: null, source: 'test', onOpenPopup: (...args) => opened.push(args) },
    )
    expect(opened).toEqual([[POPUP_SCREEN, { [P101_RUN]: P102_RUN }]])
  })
})
