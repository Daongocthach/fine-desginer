import type { WidgetConfig } from '@/features/widgets/types'
import { matchesRule, type BindingValueRule } from '@/features/widgets/utils/binding-values.utils'
import { getTagTypeCategory } from './tag-picker.utils'

/**
 * Colour of a property driven by a tag, edited in the binding row itself:
 * onOff (two colours), threshold (`≥ n` rows, highest first) or states (`= v`
 * rows), each with an "otherwise" colour. Stored as the usual `rules` +
 * `defaultResult` of the binding transform; anything else is `custom` and
 * stays with the full editor.
 */
export type ColorRuleKind = 'onOff' | 'threshold' | 'states'

export interface ColorRuleRow {
  value: number | string
  color: string
}

export type ColorRuleModel =
  | { kind: 'onOff'; on: string; off: string }
  | { kind: 'threshold' | 'states'; rows: ColorRuleRow[]; otherwise: string }
  | { kind: 'custom' }
  | { kind: 'none' }

export const COLOR_RULE_KINDS: readonly ColorRuleKind[] = ['onOff', 'threshold', 'states']

const GREEN = '#22c55e'
const RED = '#ef4444'
const AMBER = '#f59e0b'
const SLATE = '#64748b'

const rulesOf = (transform: WidgetConfig): BindingValueRule[] =>
  Array.isArray(transform.rules) ? (transform.rules as BindingValueRule[]) : []

const colorText = (value: unknown, fallback: string) => (typeof value === 'string' && value ? value : fallback)

/** The kind that fits a tag type best. */
export function colorKindForTag(dataType?: string | null): ColorRuleKind {
  const category = getTagTypeCategory(dataType)
  if (category === 'NUMBER') return 'threshold'
  if (category === 'STRING') return 'states'
  return 'onOff'
}

/** Starting colours of a kind. */
export function defaultColorModel(kind: ColorRuleKind): ColorRuleModel {
  if (kind === 'onOff') return { kind, on: GREEN, off: SLATE }
  if (kind === 'threshold')
    return {
      kind,
      rows: [
        { value: 95, color: RED },
        { value: 80, color: AMBER },
      ],
      otherwise: GREEN,
    }
  return {
    kind,
    rows: [
      { value: 1, color: GREEN },
      { value: 2, color: RED },
    ],
    otherwise: SLATE,
  }
}

const isTrueValue = (value: unknown) => value === true || value === 1 || value === 'true'

/** What the inline editor shows for a binding transform. */
export function colorModelOf(transform: WidgetConfig): ColorRuleModel {
  const rules = rulesOf(transform)
  if (rules.length === 0) return { kind: 'none' }
  // Formulas, ranges or text formats change the value before the rules: keep the full editor.
  const shaped = ['formula', 'scale', 'offset', 'multiplier', 'min', 'max', 'format'].some(
    (key) => transform[key] !== undefined && transform[key] !== null && transform[key] !== '',
  )
  if (shaped || transform.invert === true) return { kind: 'custom' }
  const otherwise = colorText(transform.defaultResult, '')
  if (rules.length === 1 && rules[0].op === '==' && isTrueValue(rules[0].value)) {
    return { kind: 'onOff', on: colorText(rules[0].result, GREEN), off: otherwise || SLATE }
  }
  const rows = rules.map((rule) => ({ value: rule.value as number | string, color: colorText(rule.result, '') }))
  if (rows.some((row) => !row.color || typeof row.value === 'boolean')) return { kind: 'custom' }
  if (rules.every((rule) => rule.op === '>=' && typeof rule.value === 'number')) {
    const sorted = [...rows].sort((a, b) => Number(b.value) - Number(a.value))
    if (sorted.every((row, index) => row === rows[index])) return { kind: 'threshold', rows, otherwise }
  }
  if (rules.every((rule) => rule.op === '==')) return { kind: 'states', rows, otherwise }
  return { kind: 'custom' }
}

/** Transform patch (`rules` + `defaultResult`) for a model; other transform keys are kept by the caller. */
export function colorRulesPatch(model: ColorRuleModel): WidgetConfig {
  if (model.kind === 'onOff') return { rules: [{ op: '==', value: true, result: model.on }], defaultResult: model.off }
  if (model.kind === 'threshold') {
    const rows = [...model.rows].sort((a, b) => Number(b.value) - Number(a.value))
    return {
      rules: rows.map((row) => ({ op: '>=', value: Number(row.value), result: row.color })),
      defaultResult: model.otherwise || undefined,
    }
  }
  if (model.kind === 'states')
    return {
      rules: model.rows.map((row) => ({ op: '==', value: row.value, result: row.color })),
      defaultResult: model.otherwise || undefined,
    }
  return {}
}

/** Transform of a new colour binding on a tag of `dataType`. */
export function colorBindingTransform(dataType?: string | null): WidgetConfig {
  return colorRulesPatch(defaultColorModel(colorKindForTag(dataType)))
}

/**
 * Which part of the model a live tag value selects: a row index, 'on' / 'off'
 * or 'otherwise'. Undefined without a value.
 */
export function activeColorPart(
  model: ColorRuleModel,
  value: unknown,
): number | 'on' | 'off' | 'otherwise' | undefined {
  if (value === undefined || value === null) return undefined
  if (model.kind === 'onOff') return matchesRule(value, { op: '==', value: true, result: '' }) ? 'on' : 'off'
  if (model.kind === 'threshold' || model.kind === 'states') {
    const op = model.kind === 'threshold' ? '>=' : '=='
    const rows =
      model.kind === 'threshold' ? [...model.rows].sort((a, b) => Number(b.value) - Number(a.value)) : model.rows
    const hit = rows.find((row) => matchesRule(value, { op, value: row.value, result: row.color }))
    return hit ? model.rows.indexOf(hit) : 'otherwise'
  }
  return undefined
}

/** A state value typed by the user: a number when it reads as one, else the text. */
export function parseStateValue(text: string): number | string {
  const trimmed = text.trim()
  const number = Number(trimmed)
  return trimmed !== '' && Number.isFinite(number) ? number : trimmed
}
