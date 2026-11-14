import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import type { DesignerScreen } from '../types'
import { toSaveScreenDesignPayload } from './design-payload.utils'
import { localizeWidgetDefaults } from './palette.utils'
import { applyScreenProperty } from './screen-properties.utils'
import { duplicateWidgetInputs, pasteWidgetInputs } from './widget-clipboard.utils'

const screen: DesignerScreen = { id: 'screen-1', width: 800, height: 600, name: 'Main' }

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 10,
    y: 20,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 1,
    config: {},
    ...overrides,
  }
}

describe('toSaveScreenDesignPayload', () => {
  it('sends geometry as a position and drops incomplete bindings and actions', () => {
    const payload = toSaveScreenDesignPayload(
      screen,
      [
        widget('w1', {
          type: 'button',
          bindings: [{ tagId: 'tag-1', property: 'text', transform: { scale: 2 } }, { property: 'value' }],
          actions: [{ event: 'CLICK', type: 'OPEN_POPUP', target: 'p1' }, { event: 'CLICK' }],
        }),
      ],
      'en',
    )

    expect(payload.editingLocale).toBe('en')
    expect(payload.screen).toMatchObject({ name: 'Main', width: 800, height: 600 })
    expect(payload.widgets[0]).toMatchObject({
      id: 'w1',
      type: 'BUTTON',
      position: { x: 10, y: 20, width: 100, height: 40, rotation: 0, zIndex: 1 },
      bindings: [{ tagId: 'tag-1', property: 'text', bindingType: 'READ', config: { scale: 2 } }],
      actions: [{ event: 'CLICK', action: 'OPEN_POPUP', target: 'p1', config: {} }],
    })
  })
})

describe('widget clipboard', () => {
  it('duplicates the selection one grid step away and on top, keeping its stacking order', () => {
    const widgets = [widget('a', { zIndex: 4 }), widget('b', { zIndex: 9, parentWidgetId: 'a' }), widget('c')]
    const copies = duplicateWidgetInputs(widgets, ['b', 'c'], 10, 'screen-1')

    expect(copies).toHaveLength(2)
    // c (z 1) stays below b (z 9); both land above the highest existing layer (9).
    expect(copies[0]).toMatchObject({ name: 'b 1', x: 20, y: 30, zIndex: 11, parentWidgetId: 'a' })
    expect(copies[1]).toMatchObject({ name: 'c 1', zIndex: 10 })
  })

  it('numbers copies with the next free number instead of stacking suffixes', () => {
    const widgets = [
      widget('a', { name: 'Button' }),
      widget('b', { name: 'Button 1' }),
      widget('c', { name: 'Button 3' }),
    ]

    expect(duplicateWidgetInputs(widgets, ['a'], 10, 'screen-1')[0].name).toBe('Button 4')
    expect(duplicateWidgetInputs(widgets, ['b'], 10, 'screen-1')[0].name).toBe('Button 4')
    expect(duplicateWidgetInputs([widget('x', { name: 'Lamp' })], ['x'], 10, 'screen-1')[0].name).toBe('Lamp 1')
    expect(duplicateWidgetInputs(widgets, ['a', 'b'], 10, 'screen-1').map((copy) => copy.name)).toEqual([
      'Button 4',
      'Button 5',
    ])
  })

  it('duplicates a container together with its children', () => {
    const widgets = [widget('panel', { type: 'PANEL' }), widget('child', { parentWidgetId: 'panel' })]
    const copies = duplicateWidgetInputs(widgets, ['panel'], 10, 'screen-1')

    expect(copies).toHaveLength(2)
    expect(copies[1].parentWidgetId).toBe(copies[0].id)
    expect(copies[1].name).toBe('child')
  })

  it('pastes copies with new ids, remapping parents copied together', () => {
    const clipboard = [
      widget('panel', { type: 'PANEL' }),
      widget('child', {
        parentWidgetId: 'panel',
        bindings: [{ id: 'b1', widgetId: 'child', tagId: 't', property: 'text' }],
      }),
      widget('orphan', { parentWidgetId: 'not-copied' }),
    ]
    const pasted = pasteWidgetInputs(clipboard, [widget('existing', { zIndex: 7 })], 20, 'screen-1')

    const [panel, child, orphan] = pasted
    expect(panel.id).not.toBe('panel')
    expect(child.parentWidgetId).toBe(panel.id)
    expect(orphan.parentWidgetId).toBeNull()
    expect(child.bindings?.[0]).toMatchObject({ id: undefined, widgetId: undefined, tagId: 't' })
    expect(pasted.map((item) => item.zIndex)).toEqual([8, 9, 10])
    expect(panel).toMatchObject({ x: 30, y: 40 })
  })

  it('keeps popup screen action targets when copying widgets', () => {
    const clipboard = [
      widget('card', {
        actions: [
          { event: 'CLICK', action: 'OPEN_POPUP', target: 'popup' },
          { event: 'CLICK', action: 'OPEN_POPUP', target: 'not-copied' },
          { event: 'CLICK', action: 'WRITE_TAG', target: 'tag-1' },
        ],
      }),
      widget('popup', { type: 'PANEL' }),
    ]
    const [card, panel] = pasteWidgetInputs(clipboard, [], 0, 'screen-2')

    expect(panel.id).not.toBe('popup')
    expect(card.actions?.map((action) => action.target)).toEqual(['popup', 'not-copied', 'tag-1'])
  })
})

describe('applyScreenProperty', () => {
  it('applies a known resolution preset and remembers its name', () => {
    const next = applyScreenProperty(screen, 'resolution', '1280 × 720 (HD)')
    expect(next).toMatchObject({ width: 1280, height: 720, config: { resolutionName: '1280 × 720 (HD)' } })
    expect(applyScreenProperty(screen, 'resolution', 'unknown')).toBeNull()
  })

  it('keeps the screen at least 320 × 240', () => {
    expect(applyScreenProperty(screen, 'width', 100)?.width).toBe(320)
    expect(applyScreenProperty(screen, 'height', 'abc')?.height).toBe(240)
  })
})
describe('localizeWidgetDefaults', () => {
  it('translates palette starter text and option labels into the UI language', () => {
    const config = {
      value: 'auto',
      label: 'Automatic',
      variant: 'primary',
      options: [
        { label: 'Automatic', value: 'auto' },
        { label: 'Custom', value: 'custom' },
      ],
    }
    expect(localizeWidgetDefaults('select', config, i18n.t)).toEqual({
      value: 'auto',
      label: 'Automatic',
      variant: 'primary',
      options: [
        { label: 'Tự động', value: 'auto' },
        { label: 'Custom', value: 'custom' },
      ],
    })
    expect(localizeWidgetDefaults('BUTTON', { text: 'Button', variant: 'primary' }, i18n.t)).toEqual({
      text: 'Nút bấm',
      variant: 'primary',
    })
    expect(localizeWidgetDefaults('BUTTON', undefined, i18n.t)).toBeUndefined()
  })
})
