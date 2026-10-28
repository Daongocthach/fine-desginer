import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { applyTransform } from '@/features/widgets/utils/binding-values.utils'
import { writeTagActionValue } from '@/features/widgets/utils/widget-actions.utils'
import { bindTag, filterTagsByPattern, orderWidgets, pairWidgetsWithTags } from './binding.utils'
import { formatShortcut } from './shortcut.utils'
import { createSymbolDefinition, generateTagArray, gridSize, instantiateSymbol } from './symbol.utils'
import { parseDesignerPreferences } from '../stores/designer-preferences.store'

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  }
}

const card = [
  widget('panel', { type: 'PANEL', x: 100, y: 50, width: 200, height: 80, zIndex: 2 }),
  widget('label', {
    parentWidgetId: 'panel',
    x: 110,
    y: 60,
    config: { text: '{{tag.name}} ({{tag.unit}})' },
    zIndex: 3,
  }),
  widget('value', {
    type: 'NUMERIC_VALUE',
    parentWidgetId: 'panel',
    x: 110,
    y: 90,
    zIndex: 4,
    bindings: [{ id: 'b1', property: 'value', tagId: 'template-tag', bindingType: 'READ' }],
  }),
]
const tags = [
  { id: 't1', name: 'Tag0001', address: 'ns=1;s=T1', unit: '°C' },
  { id: 't2', name: 'Tag0002', address: 'ns=1;s=T2', unit: 'bar' },
  { id: 't3', name: 'Tag0003', address: 'ns=1;s=T3', unit: null },
]

describe('symbols', () => {
  it('stores widgets relative to the selection bounds', () => {
    const definition = createSymbolDefinition(card, ['panel'])
    expect(definition).toMatchObject({ width: 200, height: 80 })
    expect(definition?.widgets.map((item) => [item.id, item.x, item.y, item.zIndex])).toEqual([
      ['panel', 0, 0, 0],
      ['label', 10, 10, 1],
      ['value', 10, 40, 2],
    ])
    expect(definition?.widgets[2].bindings[0]).not.toHaveProperty('id')
  })

  it('inserts copies with new ids and keeps links between them', () => {
    const definition = createSymbolDefinition(card, ['panel'])!
    const created = instantiateSymbol(definition, { x: 500, y: 300 }, 'screen-2', 10)
    const [panel, label, value] = created
    expect(panel).toMatchObject({ x: 500, y: 300, zIndex: 10, parentWidgetId: null })
    expect(label.parentWidgetId).toBe(panel.id)
    expect(value.parentWidgetId).toBe(panel.id)
    expect(panel.id).not.toBe('panel')
    // Without a tag the template texts and bindings stay as they are.
    expect(label.config).toEqual({ text: '{{tag.name}} ({{tag.unit}})' })
    expect(value.bindings?.[0].tagId).toBe('template-tag')
  })

  it('repeats a template per tag in a grid, retargeting bindings and placeholders', () => {
    const definition = createSymbolDefinition(card, ['panel'])!
    const layout = { columns: 2, gapX: 10, gapY: 20, origin: { x: 0, y: 0 } }
    const created = generateTagArray(definition, tags, layout, 'screen-1', 1)
    expect(created).toHaveLength(9)
    const panels = created.filter((item) => item.type === 'PANEL')
    expect(panels.map((item) => [item.x, item.y])).toEqual([
      [0, 0],
      [210, 0],
      [0, 100],
    ])
    const values = created.filter((item) => item.type === 'NUMERIC_VALUE')
    expect(values.map((item) => item.bindings?.[0].tagId)).toEqual(['t1', 't2', 't3'])
    const labels = created.filter((item) => item.type === 'TEXT')
    expect(labels.map((item) => item.config?.text)).toEqual(['Tag0001 (°C)', 'Tag0002 (bar)', 'Tag0003 ()'])
    expect(gridSize(3, definition, layout)).toEqual({ width: 410, height: 180 })
  })

  it('binds the first widget of a template without bindings', () => {
    const definition = createSymbolDefinition([widget('led', { type: 'ICON' })], ['led'])!
    const [copy] = generateTagArray(
      definition,
      tags.slice(0, 1),
      { columns: 1, gapX: 0, gapY: 0, origin: { x: 0, y: 0 } },
      's',
      0,
    )
    expect(copy.bindings).toEqual([{ property: 'value', tagId: 't1', bindingType: 'READ', transform: {} }])
  })
})

describe('bulk binding helpers', () => {
  it('orders widgets in reading order and pairs them with tags', () => {
    const widgets = [widget('r2c1', { x: 0, y: 100 }), widget('r1c2', { x: 50, y: 2 }), widget('r1c1', { x: 0, y: 0 })]
    const ordered = orderWidgets(widgets, 'position')
    expect(ordered.map((item) => item.id)).toEqual(['r1c1', 'r1c2', 'r2c1'])
    expect(pairWidgetsWithTags(ordered, tags.slice(0, 2)).map(({ widget: w, tag }) => [w.id, tag.id])).toEqual([
      ['r1c1', 't1'],
      ['r1c2', 't2'],
    ])
  })

  it('filters tags by text or regular expression', () => {
    expect(filterTagsByPattern(tags, '0002').tags.map((tag) => tag.id)).toEqual(['t2'])
    expect(filterTagsByPattern(tags, '/T[13]$/').tags.map((tag) => tag.id)).toEqual(['t1', 't3'])
    expect(filterTagsByPattern(tags, '/[/').error).toBe(true)
  })

  it('replaces the binding of the same property', () => {
    const led = widget('led', {
      type: 'ICON',
      bindings: [{ id: 'x', property: 'value', tagId: 'old', bindingType: 'READ' }],
    })
    expect(bindTag(led, 'new')).toEqual([
      expect.objectContaining({ id: 'x', property: 'value', tagId: 'new', bindingType: 'READ' }),
    ])
    expect(bindTag(led, 'color-tag', 'color')).toHaveLength(2)
  })
})

describe('binding transform', () => {
  it('rounds, maps thresholds and formats', () => {
    const rules = [
      { op: '>=', value: 95, result: '#ef4444' },
      { op: '>=', value: 80, result: '#f59e0b' },
    ]
    expect(applyTransform(96.4, { transform: { rules, defaultResult: '#22c55e' } })).toBe('#ef4444')
    expect(applyTransform(81, { transform: { rules, defaultResult: '#22c55e' } })).toBe('#f59e0b')
    expect(applyTransform(10, { transform: { rules, defaultResult: '#22c55e' } })).toBe('#22c55e')
    expect(applyTransform(1.23456, { transform: { decimals: 2, format: '{value} °C' } })).toBe('1.23 °C')
    expect(applyTransform(true, { transform: { rules: [{ op: '==', value: 1, result: 'RUN' }] } })).toBe('RUN')
  })
})

describe('write tag actions', () => {
  it('computes set, toggle and increment values', () => {
    expect(writeTagActionValue({ mode: 'set', value: 5 }, 1)).toBe(5)
    expect(writeTagActionValue({ mode: 'toggle' }, true)).toBe(false)
    expect(writeTagActionValue({ mode: 'toggle' }, 0)).toBe(1)
    expect(writeTagActionValue({ mode: 'increment', value: 2 }, 3)).toBe(5)
    expect(writeTagActionValue({ mode: 'set' }, 3)).toBeUndefined()
  })
})

describe('designer preferences and shortcuts', () => {
  it('ignores malformed stored preferences', () => {
    expect(parseDesignerPreferences('not json').showGrid).toBe(true)
    expect(parseDesignerPreferences('not json').leftSidebarTab).toBe('widgets')
    const parsed = parseDesignerPreferences(
      JSON.stringify({ leftPanelWidth: 5000, showRulers: false, gridColor: 'red', leftSidebarTab: 'screens' }),
    )
    expect(parsed.leftPanelWidth).toBe(560)
    expect(parsed.showRulers).toBe(false)
    expect(parsed.gridColor).toBe('#94a3b8')
    expect(parsed.leftSidebarTab).toBe('screens')
  })

  it('moves a never-resized left panel to the current default width', () => {
    expect(parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 300 })).leftPanelWidth).toBe(320)
    expect(parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 260 })).leftPanelWidth).toBe(320)
    expect(parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 330 })).leftPanelWidth).toBe(330)
    expect(parseDesignerPreferences(JSON.stringify({ rightSidebarWidth: 300 })).rightSidebarWidth).toBe(340)
  })

  it('formats shortcuts per platform', () => {
    expect(formatShortcut(['mod', 'shift', 'G'], true)).toBe('⌘⇧G')
    expect(formatShortcut(['mod', 'shift', 'G'], false)).toBe('Ctrl+Shift+G')
  })
})
