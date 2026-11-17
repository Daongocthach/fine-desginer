import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import {
  instantiateRepeaterItem,
  parseRepeaterItems,
  repeaterContentSize,
  repeaterItemOffset,
  repeaterOwnerIds,
  repeaterSettings,
  repeaterTemplates,
  REPEATER_MAX_ITEMS,
} from './repeater.utils'

function widget(id: string, patch: Partial<DesignerWidget> = {}): DesignerWidget {
  return { id, type: 'TEXT', x: 0, y: 0, width: 100, height: 20, rotation: 0, zIndex: 0, config: {}, ...patch }
}

describe('repeaterSettings', () => {
  it('defaults and clamps the config', () => {
    expect(repeaterSettings({}, { width: 300, height: 200 })).toEqual({
      dataSource: 'jsonTag',
      direction: 'vertical',
      columns: 2,
      gap: 8,
      itemWidth: 300,
      itemHeight: 56,
      maxItems: 50,
      emptyText: '',
      itemsJson: '',
    })
    const settings = repeaterSettings({
      dataSource: 'database',
      direction: 'grid',
      columns: 40,
      gap: -5,
      itemWidth: '120',
      maxItems: 5000,
    })
    expect(settings).toMatchObject({ dataSource: 'database', direction: 'grid', columns: 12, gap: 0, itemWidth: 120 })
    expect(settings.maxItems).toBe(REPEATER_MAX_ITEMS)
    expect(repeaterSettings({ dataSource: 'nope', direction: 'diagonal' })).toMatchObject({
      dataSource: 'jsonTag',
      direction: 'vertical',
    })
  })
})

describe('parseRepeaterItems', () => {
  it('reads arrays and JSON array text, wrapping plain values', () => {
    expect(parseRepeaterItems([{ a: 1 }, 2], 10)).toEqual([{ a: 1 }, { value: 2 }])
    expect(parseRepeaterItems('[{"name":"A"},"B"]', 10)).toEqual([{ name: 'A' }, { value: 'B' }])
    expect(parseRepeaterItems('  ', 10)).toEqual([])
  })

  it('limits the count and refuses non-arrays', () => {
    expect(parseRepeaterItems([1, 2, 3, 4], 2)).toHaveLength(2)
    expect(parseRepeaterItems('{"a":1}', 10)).toBeNull()
    expect(parseRepeaterItems('[broken', 10)).toBeNull()
    expect(parseRepeaterItems(42, 10)).toBeNull()
  })
})

describe('layout', () => {
  const base = repeaterSettings({ itemWidth: 100, itemHeight: 40, gap: 10, columns: 3 })

  it('stacks items vertically, horizontally or in a grid', () => {
    expect(repeaterItemOffset(2, base)).toEqual({ x: 0, y: 100 })
    expect(repeaterItemOffset(2, { ...base, direction: 'horizontal' })).toEqual({ x: 220, y: 0 })
    expect(repeaterItemOffset(4, { ...base, direction: 'grid' })).toEqual({ x: 110, y: 50 })
  })

  it('measures the content of all items', () => {
    expect(repeaterContentSize(0, base)).toEqual({ width: 0, height: 0 })
    expect(repeaterContentSize(3, base)).toEqual({ width: 100, height: 140 })
    expect(repeaterContentSize(3, { ...base, direction: 'horizontal' })).toEqual({ width: 320, height: 40 })
    expect(repeaterContentSize(4, { ...base, direction: 'grid' })).toEqual({ width: 320, height: 90 })
    expect(repeaterContentSize(2, { ...base, direction: 'grid' })).toEqual({ width: 210, height: 40 })
  })
})

describe('template', () => {
  const repeater = widget('rep', { type: 'REPEATER', x: 50, y: 80, width: 300, height: 200 })
  const card = widget('card', { type: 'PANEL', x: 50, y: 80, parentWidgetId: 'rep' })
  const label = widget('label', {
    x: 60,
    y: 90,
    parentWidgetId: 'card',
    config: { text: '{{name}} #{{index}}' },
    actions: [
      { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: '{{screen}}' },
      { event: 'CLICK', action: 'WRITE_TAG', target: 'tag-1', config: { value: '{{setpoint}}' } },
    ],
  })
  const outside = widget('outside', { x: 0, y: 0 })
  const widgets = [repeater, card, label, outside]

  it('finds the widgets nested in a repeater', () => {
    const owners = repeaterOwnerIds(widgets)
    expect([...owners.entries()]).toEqual([
      ['card', 'rep'],
      ['label', 'rep'],
    ])
    expect(
      repeaterTemplates(widgets)
        .get('rep')
        ?.map((item) => item.id),
    ).toEqual(['card', 'label'])
    expect(repeaterOwnerIds([outside, card]).size).toBe(0)
  })

  it('makes item copies with own ids, cell positions and filled placeholders', () => {
    const template = repeaterTemplates(widgets).get('rep') ?? []
    const [cardCopy, labelCopy] = instantiateRepeaterItem(
      template,
      repeater,
      { name: 'Pump', screen: 'screen-9', setpoint: 75 },
      2,
    )
    expect(cardCopy).toMatchObject({ id: 'card#2', parentWidgetId: null, x: 0, y: 0 })
    expect(labelCopy).toMatchObject({ id: 'label#2', parentWidgetId: 'card#2', x: 10, y: 10 })
    expect(labelCopy.config.text).toBe('Pump #2')
    expect(labelCopy.actions?.[0].target).toBe('screen-9')
    expect(labelCopy.actions?.[1]).toMatchObject({ target: 'tag-1', config: { value: 75 } })
    expect(label.config.text).toBe('{{name}} #{{index}}')
  })

  it('keeps the placeholders when there is no item (design preview without sample data)', () => {
    const [copy] = instantiateRepeaterItem([label], repeater, undefined, 1)
    expect(copy.config.text).toBe('{{name}} #{{index}}')
    expect(copy.id).toBe('label#1')
  })
  it('keeps a nested repeater and its widgets in the outer template, with their placeholders for the nested item', () => {
    const inner = widget('inner', {
      type: 'REPEATER',
      x: 60,
      y: 90,
      parentWidgetId: 'card',
      config: { dataSource: 'json', itemsJson: '{{projects}}' },
    })
    const project = widget('project', { x: 60, y: 90, parentWidgetId: 'inner', config: { text: '{{name}}' } })
    const template = repeaterTemplates([repeater, card, inner, project]).get('rep') ?? []
    expect(template.map((item) => item.id)).toEqual(['card', 'inner', 'project'])

    const [, innerCopy, projectCopy] = instantiateRepeaterItem(
      template,
      repeater,
      { name: 'Xưởng 9', projects: [{ name: 'sandcore' }] },
      0,
    )
    expect(innerCopy.config.itemsJson).toBe('[{"name":"sandcore"}]')
    expect(projectCopy).toMatchObject({ id: 'project#0', parentWidgetId: 'inner#0', x: 10, y: 10 })
    expect(projectCopy.config.text).toBe('{{name}}')
  })
})
