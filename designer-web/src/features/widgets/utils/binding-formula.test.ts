import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { boundTagIds, resolveWidgetBindingValues, sameBoundTagValues } from './binding-values.utils'

const RUN = '11111111-1111-4111-8111-111111111111'
const FAULT = '22222222-2222-4222-8222-222222222222'

const widget: DesignerWidget = {
  id: 'w',
  type: 'INDICATOR',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  zIndex: 0,
  config: {},
  bindings: [
    {
      property: 'color',
      tagId: RUN,
      bindingType: 'READ',
      transform: {
        formula: 'value && !a',
        formulaTags: { a: FAULT },
        rules: [{ op: '==', value: true, result: '#22c55e' }],
        defaultResult: '#64748b',
      },
    },
  ],
}

const reading = (value: unknown) => ({ value, quality: 'GOOD', timestamp: '2026-01-01T00:00:00Z', datasourceId: 'd' })

describe('binding formulas', () => {
  it('combine the bound tag with other tags before the rules', () => {
    expect(resolveWidgetBindingValues(widget, { [RUN]: reading(true), [FAULT]: reading(false) }).color).toBe('#22c55e')
    expect(resolveWidgetBindingValues(widget, { [RUN]: reading(true), [FAULT]: reading(true) }).color).toBe('#64748b')
  })

  it('read and watch the formula tags', () => {
    expect(boundTagIds([widget])).toEqual([RUN, FAULT].sort())
    const before = { [RUN]: reading(true), [FAULT]: reading(false) }
    expect(sameBoundTagValues(widget, before, { ...before, [FAULT]: reading(true) })).toBe(false)
  })
})
