import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { findScreenProblems } from './screen-problems.utils'
import type { TagOption } from './tag-picker.utils'

const SPEED = '11111111-1111-4111-8111-111111111111'
const LABEL = '22222222-2222-4222-8222-222222222222'
const RUN = '33333333-3333-4333-8333-333333333333'
const GONE = '99999999-9999-4999-8999-999999999999'

const tags: TagOption[] = [
  { id: SPEED, name: 'P101_Speed', dataType: 'FLOAT', access: 'READ_WRITE' },
  { id: LABEL, name: 'P101_Label', dataType: 'STRING', access: 'READ' },
  { id: RUN, name: 'P101_Run', dataType: 'BOOLEAN', access: 'READ' },
]

function widget(patch: Partial<DesignerWidget> & Pick<DesignerWidget, 'id' | 'type'>): DesignerWidget {
  return { x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0, config: {}, ...patch }
}

describe('findScreenProblems', () => {
  it('reports references to tags that no longer exist (bindings, formulas, writes, popup parameters)', () => {
    const problems = findScreenProblems(
      [
        widget({
          id: 'w1',
          type: 'NUMERIC_VALUE',
          bindings: [{ property: 'value', tagId: GONE, config: { formula: 'value && a', formulaTags: { a: GONE } } }],
          actions: [
            { event: 'click', action: 'WRITE_TAG', target: GONE },
            { event: 'click', action: 'OPEN_POPUP', target: 'p', config: { tagMap: { [SPEED]: GONE } } },
          ],
        }),
      ],
      tags,
    )
    expect(problems.map((problem) => [problem.kind, problem.detail])).toEqual([
      ['brokenTag', 'value'],
      ['brokenTag', 'value.a'],
      ['brokenTag', 'click'],
    ])
  })

  it('matches tag ids case-insensitively and skips broken checks while tags are not loaded', () => {
    const bound = widget({
      id: 'w1',
      type: 'NUMERIC_VALUE',
      bindings: [{ property: 'value', tagId: SPEED.toUpperCase() }],
    })
    const broken = widget({ id: 'w2', type: 'NUMERIC_VALUE', bindings: [{ property: 'value', tagId: GONE }] })
    expect(findScreenProblems([bound], tags)).toEqual([])
    expect(findScreenProblems([broken], undefined)).toEqual([])
  })

  it('flags writes to read-only tags', () => {
    const problems = findScreenProblems(
      [widget({ id: 'w1', type: 'SWITCH', bindings: [{ property: 'value', tagId: RUN, bindingType: 'TWO_WAY' }] })],
      tags,
    )
    expect(problems).toEqual([
      { kind: 'writeReadOnly', severity: 'error', widgetId: 'w1', detail: 'value', tagId: RUN },
    ])
  })

  it('flags a text tag on numeric or on/off properties unless a formula or rules convert it', () => {
    const problems = findScreenProblems(
      [
        widget({
          id: 'w1',
          type: 'RECTANGLE',
          bindings: [
            { property: 'fillLevel', tagId: LABEL },
            { property: 'visible', tagId: LABEL },
            { property: 'fill', tagId: LABEL },
            { property: 'blink', tagId: LABEL, config: { rules: [{ op: '==', value: 'ALARM', result: true }] } },
          ],
        }),
        widget({ id: 'w2', type: 'PROGRESS_BAR', bindings: [{ property: 'value', tagId: LABEL }] }),
        widget({ id: 'w3', type: 'NUMERIC_VALUE', bindings: [{ property: 'value', tagId: LABEL }] }),
      ],
      tags,
    )
    expect(problems.map((problem) => [problem.widgetId, problem.kind, problem.detail])).toEqual([
      ['w1', 'typeMismatch', 'fillLevel'],
      ['w1', 'typeMismatch', 'visible'],
      ['w2', 'typeMismatch', 'value'],
    ])
  })

  it('flags value displays and controls with no tag, and binding rows with no tag chosen', () => {
    const problems = findScreenProblems(
      [
        widget({ id: 'display', type: 'NUMERIC_VALUE' }),
        widget({ id: 'switch', type: 'SWITCH', bindings: [{ property: 'value' }] }),
        widget({ id: 'scripted', type: 'SLIDER', actions: [{ event: 'change', action: 'RUN_SCRIPT' }] }),
        widget({ id: 'trend', type: 'REALTIME_TREND', config: { series: [{ tagId: SPEED }] } }),
        widget({ id: 'button', type: 'BUTTON' }),
        widget({ id: 'label', type: 'TEXT' }),
        widget({ id: 'status', type: 'ICON', config: { iconStatusEnabled: true } }),
      ],
      tags,
    )
    expect(problems.map((problem) => [problem.widgetId, problem.kind])).toEqual([
      ['switch', 'emptyBinding'],
      ['display', 'unbound'],
      ['switch', 'unbound'],
      ['status', 'unbound'],
    ])
  })
})
