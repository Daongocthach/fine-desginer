import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from '../types'
import { resolveWidgetBindingValue, sameBoundTagValues } from './binding-values.utils'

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
