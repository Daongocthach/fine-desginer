import { describe, expect, it } from 'vitest'
import { applyTransform } from '@/features/widgets/utils/binding-values.utils'
import {
  activeColorPart,
  colorBindingTransform,
  colorKindForTag,
  colorModelOf,
  colorRulesPatch,
  defaultColorModel,
} from './color-rules.utils'

const colorFor = (transform: Record<string, unknown>, value: unknown) =>
  applyTransform(value, { property: 'fill', transform })

describe('colour rules', () => {
  it('picks the kind from the tag type', () => {
    expect(colorKindForTag('Bool')).toBe('onOff')
    expect(colorKindForTag('Float')).toBe('threshold')
    expect(colorKindForTag('String')).toBe('states')
  })

  it('on/off: two colours, true and 1 count as on', () => {
    const transform = colorRulesPatch({ kind: 'onOff', on: '#00ff00', off: '#ff0000' })
    expect(colorFor(transform, true)).toBe('#00ff00')
    expect(colorFor(transform, 1)).toBe('#00ff00')
    expect(colorFor(transform, false)).toBe('#ff0000')
    expect(colorModelOf(transform)).toEqual({ kind: 'onOff', on: '#00ff00', off: '#ff0000' })
  })

  it('thresholds are kept highest first, so the first match is the right one', () => {
    const transform = colorRulesPatch({
      kind: 'threshold',
      rows: [
        { value: 80, color: 'amber' },
        { value: 95, color: 'red' },
      ],
      otherwise: 'green',
    })
    expect(colorFor(transform, 97)).toBe('red')
    expect(colorFor(transform, 85)).toBe('amber')
    expect(colorFor(transform, 10)).toBe('green')
    const model = colorModelOf(transform)
    expect(model).toMatchObject({ kind: 'threshold', rows: [{ value: 95 }, { value: 80 }] })
    expect(activeColorPart(model, 85)).toBe(1)
    expect(activeColorPart(model, 10)).toBe('otherwise')
  })

  it('reads the old dialog presets and leaves anything else to the full editor', () => {
    expect(colorModelOf(colorBindingTransform('Int16')).kind).toBe('threshold')
    expect(colorModelOf(colorRulesPatch(defaultColorModel('states'))).kind).toBe('states')
    expect(colorModelOf({}).kind).toBe('none')
    expect(colorModelOf({ rules: [{ op: '>', value: 5, result: 'red' }] }).kind).toBe('custom')
    expect(colorModelOf({ formula: 'value * 2', rules: [{ op: '>=', value: 5, result: 'red' }] }).kind).toBe('custom')
  })
})
