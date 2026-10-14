import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { applyFormula } from './binding-values.utils'
import {
  conditionFormula,
  conditionProblem,
  readAnimationCondition,
  withAnimationCondition,
  type AnimationCondition,
} from './flow-condition.utils'

const widget: Pick<DesignerWidget, 'id' | 'bindings'> = { id: 'w1', bindings: [] }

const condition: AnimationCondition = {
  join: 'and',
  rows: [
    { tagId: 'run', op: '==', value: '1' },
    { tagId: 'flow', op: '>', value: '5' },
  ],
}

describe('animation condition', () => {
  it('builds a formula from the rows (numbers, booleans, text)', () => {
    expect(conditionFormula(condition)).toBe('value == 1 && t2 > 5')
    expect(
      conditionFormula({
        join: 'or',
        rows: [
          { tagId: 'a', op: '==', value: 'true' },
          { tagId: 'b', op: '!=', value: 'Fault' },
        ],
      }),
    ).toBe('value == true || t2 != "Fault"')
  })

  it('saves it as a READ binding with formula tags and reads it back', () => {
    const bindings = withAnimationCondition(widget, 'flowing', condition)
    expect(bindings).toHaveLength(1)
    expect(bindings[0]).toMatchObject({
      property: 'flowing',
      tagId: 'run',
      bindingType: 'READ',
      transform: { formula: 'value == 1 && t2 > 5', formulaTags: { t2: 'flow' } },
    })
    expect(readAnimationCondition({ bindings }, 'flowing')).toEqual(condition)
  })

  it('evaluates like any binding formula', () => {
    const [binding] = withAnimationCondition(widget, 'flowing', condition)
    const snapshot = { flow: { value: 12 } } as never
    expect(applyFormula(1, 'good', binding, snapshot)).toBe(true)
    expect(applyFormula(0, 'good', binding, snapshot)).toBe(false)
    // A missing extra tag gives no result (the pipe then stops at runtime).
    expect(applyFormula(1, 'good', binding, {} as never)).toBeUndefined()
  })

  it('keeps a free formula and reports problems', () => {
    const custom = { ...condition, formula: 'value && t2 > 10' }
    const [binding] = withAnimationCondition(widget, 'flowing', custom)
    expect(binding.transform?.formula).toBe('value && t2 > 10')
    expect(conditionProblem({ join: 'and', rows: [{ tagId: '', op: '==', value: '1' }] })).toBe('noTag')
    expect(conditionProblem({ ...condition, formula: 'value >' })).toBe('formula')
  })

  it('removes the binding when no row has a tag, keeping other bindings', () => {
    const other = { property: 'flowColor', tagId: 'c' }
    const bindings = withAnimationCondition(
      { id: 'w1', bindings: [other, { property: 'flowing', tagId: 'x' }] },
      'flowing',
      { join: 'and', rows: [{ tagId: '', op: '==', value: '1' }] },
    )
    expect(bindings).toEqual([other])
  })

  it('reads a plain binding made in the Data tab as "tag ≠ 0"', () => {
    expect(readAnimationCondition({ bindings: [{ property: 'flowing', tagId: 'p' }] }, 'flowing')?.rows).toEqual([
      { tagId: 'p', op: '!=', value: '0' },
    ])
  })
})
