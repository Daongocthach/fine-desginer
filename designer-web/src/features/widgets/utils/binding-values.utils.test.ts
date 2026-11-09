import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from '../types'
import {
  boundTagIds,
  primaryBindingValue,
  resolveWidgetBindingValue,
  resolveWidgetBindingValues,
  sameBoundTagValues,
  widgetDataQuality,
} from './binding-values.utils'

const widget: DesignerWidget = {
  id: 'w1',
  type: 'TEXT',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  zIndex: 0,
  config: {},
  bindings: [
    { property: 'text', tagId: 't1' },
    { property: 'value', tagId: 't2', transform: { multiplier: 2 } },
    { property: 'value', tagId: 't3', bindingType: 'WRITE' },
  ],
}

const reading = (value: unknown, timestamp = 'a', quality = 'Good') => ({
  value,
  quality,
  timestamp,
  datasourceId: 'd',
})

describe('binding values', () => {
  it('prefers the value property and applies transforms', () => {
    expect(resolveWidgetBindingValue(widget, { t1: reading('x'), t2: reading(4) })).toBe(8)
    expect(resolveWidgetBindingValue(widget, { t1: reading('x') })).toBe('x')
  })

  it('never uses style or behavior bindings as the main value', () => {
    expect(primaryBindingValue({ color: '#ef4444' })).toBeUndefined()
    expect(primaryBindingValue({ visible: false })).toBeUndefined()
    expect(primaryBindingValue({ disabled: true, opacity: 0.5 })).toBeUndefined()
    expect(primaryBindingValue({ value: 1, color: 'x' })).toBe(1)
    expect(primaryBindingValue({ color: 'x', state: 'on' })).toBe('on')
    expect(primaryBindingValue({ checked: true })).toBe(true)
    expect(primaryBindingValue({})).toBeUndefined()
  })

  it('leaves the static config in place while a bound tag has no reading', () => {
    const values = resolveWidgetBindingValues(widget, { t1: reading(null, 'a', 'Bad'), t2: reading(undefined) })
    expect(values).not.toHaveProperty('text')
    expect(values).not.toHaveProperty('value')
    expect(resolveWidgetBindingValues(widget, { t1: reading(0) }).text).toBe(0)
  })

  it('compares only the readings of tags the widget reads', () => {
    const before: TagValueSnapshot = { t1: reading(1), t2: reading(2), t3: reading(3), other: reading(0) }

    expect(sameBoundTagValues(widget, before, { ...before, other: reading(9), t3: reading(9) })).toBe(true)
    expect(sameBoundTagValues(widget, before, { ...before, t2: reading(5) })).toBe(false)
    // Quality and time are shown by some widgets, so they count as changes.
    expect(sameBoundTagValues(widget, before, { ...before, t1: reading(1, 'b') })).toBe(false)
    expect(sameBoundTagValues(widget, before, { ...before, t1: reading(1, 'a', 'Bad') })).toBe(false)
    expect(sameBoundTagValues(widget, before, { t2: reading(2) })).toBe(false)
  })
})

describe('text template bindings', () => {
  const templateWidget: DesignerWidget = {
    ...widget,
    id: 'w2',
    config: {
      text: 'static',
      textTemplate: {
        version: 1,
        source: '{{a}} / {{b | fixed:1}} / {{c}} / {{a}}',
        variables: [
          { alias: 'a', tagId: 'ta' },
          { alias: 'b', tagId: 'tb' },
          { alias: 'c', tagId: 'tc' },
          { alias: 'unused', tagId: 'tu' },
        ],
      },
    },
    bindings: [
      { property: 'text', tagId: 't1' },
      { property: 'color', tagId: 'tcolor' },
    ],
  }

  it('subscribes every used template tag once, plus the other bindings', () => {
    expect(boundTagIds([templateWidget])).toEqual(['t1', 'ta', 'tb', 'tc', 'tcolor'])
  })

  it('re-renders when the second or third template tag changes', () => {
    const before: TagValueSnapshot = { ta: reading(1), tb: reading(2), tc: reading(3), tu: reading(0) }
    expect(sameBoundTagValues(templateWidget, before, { ...before, tu: reading(5) })).toBe(true)
    expect(sameBoundTagValues(templateWidget, before, { ...before, tb: reading(5) })).toBe(false)
    expect(sameBoundTagValues(templateWidget, before, { ...before, tc: reading(3, 'b') })).toBe(false)
  })

  it('uses the template as text; a legacy text binding does not override it', () => {
    const values = resolveWidgetBindingValues(templateWidget, {
      t1: reading('legacy'),
      ta: reading(1),
      tb: reading(2),
      tcolor: reading('#f00'),
    })
    expect(values).toEqual({ text: '1.00 / 2.0 / -- / 1.00', color: '#f00' })
  })

  it('ignores templates on other widget types and keeps legacy text', () => {
    const button = { ...templateWidget, type: 'BUTTON' }
    expect(resolveWidgetBindingValues(button, { t1: reading('legacy') }).text).toBe('legacy')
    expect(boundTagIds([button])).toEqual(['t1', 'tcolor'])
  })
})

describe('widgetDataQuality', () => {
  const boundWidget: DesignerWidget = {
    id: 'w1',
    type: 'NUMERIC_VALUE',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    zIndex: 0,
    config: {},
    bindings: [
      { property: 'value', tagId: 't1' },
      { property: 'color', tagId: 't2' },
    ],
  }

  it('returns ok when widget has no read bindings or all are good', () => {
    const unbound = { ...boundWidget, bindings: [] }
    expect(widgetDataQuality(unbound, {})).toBe('ok')

    const snapshot: TagValueSnapshot = {
      t1: reading(10, 'ts', 'Good'),
      t2: reading('red', 'ts', 'GOOD_NON_SPECIFIC'),
    }
    expect(widgetDataQuality(boundWidget, snapshot)).toBe('ok')
  })

  it('returns noValue when any bound tag is missing or null', () => {
    const missing: TagValueSnapshot = {
      t1: reading(10, 'ts', 'Good'),
    }
    expect(widgetDataQuality(boundWidget, missing)).toBe('noValue')

    const nullVal: TagValueSnapshot = {
      t1: reading(10, 'ts', 'Good'),
      t2: reading(null, 'ts', 'Good'),
    }
    expect(widgetDataQuality(boundWidget, nullVal)).toBe('noValue')
  })

  it('returns bad when any bound tag quality is not good (takes precedence over noValue)', () => {
    const badSnapshot: TagValueSnapshot = {
      t1: reading(10, 'ts', 'Bad'),
    }
    expect(widgetDataQuality(boundWidget, badSnapshot)).toBe('bad')

    const badWithGood: TagValueSnapshot = {
      t1: reading(10, 'ts', 'UNCERTAIN'),
      t2: reading('red', 'ts', 'Good'),
    }
    expect(widgetDataQuality(boundWidget, badWithGood)).toBe('bad')
  })
})
