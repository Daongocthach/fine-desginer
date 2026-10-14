import type { DesignerWidget, WidgetBinding, WidgetConfig } from '../types'
import {
  BINDING_RULE_OPERATORS,
  MAX_FORMULA_TAGS,
  formulaProblem,
  type BindingRuleOperator,
} from './binding-values.utils'

/**
 * Condition of an animation, built in the inspector: rows of "tag – comparison – value" joined
 * by AND / OR, or a free formula over the same tags. It is saved as an ordinary READ binding of
 * the animated property (e.g. `flowing`) with a formula (`transform.formula` + `formulaTags`), so
 * the designer preview, the runtime and the release build evaluate it like any other binding.
 * The rows themselves are kept in `transform.condition` to show them again in the editor.
 */
export type ConditionJoin = 'and' | 'or'

export interface ConditionRow {
  tagId: string
  op: BindingRuleOperator
  /** Typed value: a number, true/false, or text. */
  value: string
}

export interface AnimationCondition {
  join: ConditionJoin
  rows: ConditionRow[]
  /** Free formula instead of the rows (the rows still declare the tags it reads). */
  formula?: string
}

export const MAX_CONDITION_ROWS = MAX_FORMULA_TAGS + 1

export const CONDITION_KEY = 'condition'

/** Variable name of a row in the formula: the first tag is `value`, the next ones `t2`, `t3`… */
export function conditionVariable(index: number): string {
  return index === 0 ? 'value' : `t${index + 1}`
}

/** Literal of a typed value: number, boolean or quoted text. */
export function conditionLiteral(raw: string): string {
  const text = raw.trim()
  if (text !== '' && Number.isFinite(Number(text))) return String(Number(text))
  const lower = text.toLowerCase()
  if (lower === 'true' || lower === 'false') return lower
  return JSON.stringify(text)
}

/** Formula of the rows, e.g. `value == 1 && t2 > 5`. */
export function conditionFormula(condition: AnimationCondition): string {
  const custom = condition.formula?.trim()
  if (custom) return custom
  const parts = condition.rows
    .filter((row) => row.tagId)
    .map((row, index) => `${conditionVariable(index)} ${row.op} ${conditionLiteral(row.value)}`)
  return parts.join(condition.join === 'or' ? ' || ' : ' && ')
}

/** Problem of the condition for the editor (no tag, invalid formula), or null. */
export function conditionProblem(condition: AnimationCondition): 'noTag' | 'formula' | null {
  if (!condition.rows.some((row) => row.tagId)) return 'noTag'
  return formulaProblem(conditionFormula(condition)) ? 'formula' : null
}

function isOperator(value: unknown): value is BindingRuleOperator {
  return typeof value === 'string' && (BINDING_RULE_OPERATORS as readonly string[]).includes(value)
}

/** Condition saved on the binding of `property`, if any. */
export function readAnimationCondition(widget: Pick<DesignerWidget, 'bindings'>, property: string) {
  const binding = (widget.bindings ?? []).find((item) => item.property === property && item.tagId)
  if (!binding) return undefined
  const transform = (binding.transform ?? binding.config ?? {}) as WidgetConfig
  const saved = transform[CONDITION_KEY] as Partial<AnimationCondition> | undefined
  if (saved && Array.isArray(saved.rows)) {
    const rows = saved.rows
      .filter((row): row is ConditionRow => Boolean(row) && typeof row.tagId === 'string')
      .map((row) => ({ tagId: row.tagId, op: isOperator(row.op) ? row.op : '==', value: String(row.value ?? '') }))
    return {
      join: saved.join === 'or' ? 'or' : 'and',
      rows,
      ...(typeof saved.formula === 'string' && saved.formula.trim() ? { formula: saved.formula } : {}),
    } satisfies AnimationCondition
  }
  // A plain binding (or one made in the Data tab): the tag is "on" when it is active.
  const formula = typeof transform.formula === 'string' ? transform.formula : undefined
  const extra = transform.formulaTags && typeof transform.formulaTags === 'object' ? transform.formulaTags : {}
  return {
    join: 'and',
    rows: [
      { tagId: binding.tagId!, op: '!=', value: '0' },
      ...Object.values(extra as Record<string, string>).map((tagId) => ({ tagId, op: '!=' as const, value: '0' })),
    ],
    ...(formula ? { formula } : {}),
  } satisfies AnimationCondition
}

/**
 * Bindings of `widget` with the condition saved on `property` (replacing its previous binding).
 * A condition without any tag removes the binding.
 */
export function withAnimationCondition(
  widget: Pick<DesignerWidget, 'id' | 'bindings'>,
  property: string,
  condition: AnimationCondition,
): WidgetBinding[] {
  const others = (widget.bindings ?? []).filter((item) => item.property !== property)
  const rows = condition.rows.filter((row) => row.tagId).slice(0, MAX_CONDITION_ROWS)
  if (rows.length === 0) return others
  const formulaTags = Object.fromEntries(rows.slice(1).map((row, index) => [conditionVariable(index + 1), row.tagId]))
  const existing = (widget.bindings ?? []).find((item) => item.property === property)
  const kept = { ...((existing?.transform ?? existing?.config ?? {}) as WidgetConfig) }
  // Value mapping of an older binding would turn the boolean back into something else.
  delete kept.rules
  delete kept.defaultResult
  delete kept.invert
  const binding: WidgetBinding = {
    ...(existing ?? {}),
    widgetId: widget.id,
    property,
    tagId: rows[0].tagId,
    bindingType: 'READ',
    transform: {
      ...kept,
      formula: conditionFormula({ ...condition, rows }),
      formulaTags,
      [CONDITION_KEY]: { ...condition, rows },
    },
    tag: undefined,
  }
  return [...others, binding]
}
