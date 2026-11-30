import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '../types'
import { getTextTemplate, resolveTextTemplate, textTemplateTagIds } from './text-template'
import { actionsForEvent, eventOptionsOf, scriptTagIds } from './event-actions.utils'
import { htmlTagRefIds } from '@/features/project-code/utils/html-tag-refs.utils'
import { ExprError, evaluate, parseExpression, type ExprNode } from './expr.utils'

/** Names a binding formula may use for its extra tags (`value` is the bound tag). */
export const FORMULA_VARIABLE_RE = /^[a-z][a-z0-9_]{0,19}$/
export const MAX_FORMULA_TAGS = 8

/**
 * Extra tags of a binding formula: `transform.formulaTags` maps a variable
 * name to a tag id, e.g. `{ fault: "<tag id>" }` for `value && !fault`.
 */
export function formulaTagsOf(binding: WidgetBinding): Record<string, string> {
  const raw = (binding.transform ?? binding.config ?? {}).formulaTags
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Record<string, string> = {}
  for (const [name, tagId] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_FORMULA_TAGS)) {
    if (FORMULA_VARIABLE_RE.test(name) && name !== 'value' && name !== 'quality' && typeof tagId === 'string' && tagId)
      result[name] = tagId
  }
  return result
}

function formulaOf(binding: WidgetBinding): string | undefined {
  const formula = (binding.transform ?? binding.config ?? {}).formula
  return typeof formula === 'string' && formula.trim() ? formula : undefined
}

const parsedFormulas = new Map<string, ExprNode | null>()

/** Parsed formula, cached; null when it does not parse. */
function parsedFormula(source: string): ExprNode | null {
  if (parsedFormulas.has(source)) return parsedFormulas.get(source) ?? null
  let node: ExprNode | null = null
  try {
    node = parseExpression(source)
  } catch (error) {
    if (!(error instanceof ExprError)) throw error
  }
  if (parsedFormulas.size > 500) parsedFormulas.clear()
  parsedFormulas.set(source, node)
  return node
}

/** Problem of a formula's syntax for the editor, or null when it parses. */
export function formulaProblem(source: string): string | null {
  try {
    parseExpression(source)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * Value of a binding after its formula (combines several tags, e.g.
 * `value && !fault` or `value > limit`), evaluated before scale and rules.
 * A missing extra tag or an invalid formula gives `undefined` (no value).
 */
export function applyFormula(
  value: unknown,
  quality: unknown,
  binding: WidgetBinding,
  snapshot: TagValueSnapshot,
): unknown {
  const source = formulaOf(binding)
  if (!source) return value
  const node = parsedFormula(source)
  if (!node) return undefined
  const scope: Record<string, unknown> = { value, quality }
  for (const [name, tagId] of Object.entries(formulaTagsOf(binding))) {
    const reading = snapshot[tagId]
    if (!reading || reading.value === null || reading.value === undefined) return undefined
    scope[name] = reading.value
  }
  try {
    return evaluate(node, scope)
  } catch {
    return undefined
  }
}

/** Every tag a binding reads: the bound tag and its formula's extra tags. */
export function bindingReadTagIds(binding: WidgetBinding): string[] {
  if (!binding.tagId || binding.bindingType === 'WRITE') return []
  return [binding.tagId, ...Object.values(formulaTagsOf(binding))]
}

function asConfig(binding: WidgetBinding): WidgetConfig {
  return binding.transform ?? binding.config ?? {}
}

/** Comparison of a value-mapping rule (see `BindingValueRule`). */
export type BindingRuleOperator = '==' | '!=' | '>' | '>=' | '<' | '<='

/**
 * Maps a tag value to a property value, e.g. ">= 80 → #f59e0b". Rules are
 * checked in order; the first match wins.
 */
export interface BindingValueRule {
  op: BindingRuleOperator
  value: number | string | boolean
  result: string | number | boolean
}

export const BINDING_RULE_OPERATORS: readonly BindingRuleOperator[] = ['==', '!=', '>', '>=', '<', '<=']

function asComparable(value: unknown): number | string | boolean | null {
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const numeric = Number(value)
    return value.trim() !== '' && Number.isFinite(numeric) ? numeric : value
  }
  return null
}

export function matchesRule(value: unknown, rule: BindingValueRule): boolean {
  const left = asComparable(value)
  const right = asComparable(rule.value)
  if (left === null || right === null) return false
  // Booleans compare with 1/0 so "== 1" matches a true tag.
  const l = typeof left === 'boolean' && typeof right === 'number' ? Number(left) : left
  const r = typeof right === 'boolean' && typeof left === 'number' ? Number(right) : right
  switch (rule.op) {
    case '==':
      return l === r
    case '!=':
      return l !== r
    case '>':
      return l > r
    case '>=':
      return l >= r
    case '<':
      return l < r
    case '<=':
      return l <= r
    default:
      return false
  }
}

function isRule(value: unknown): value is BindingValueRule {
  if (!value || typeof value !== 'object') return false
  const rule = value as Partial<BindingValueRule>
  return typeof rule.op === 'string' && BINDING_RULE_OPERATORS.includes(rule.op) && rule.result !== undefined
}

/**
 * Applies the binding transform: scale/offset/clamp and rounding for numbers,
 * invert for booleans, then value-mapping rules, then a `{value}` text format.
 */
export function applyTransform(value: unknown, binding: WidgetBinding): unknown {
  const transform = asConfig(binding)
  let next: unknown = value
  if (typeof next === 'number') {
    let numeric = next
    if (typeof transform.multiplier === 'number') numeric *= transform.multiplier
    if (typeof transform.scale === 'number') numeric *= transform.scale
    if (typeof transform.offset === 'number') numeric += transform.offset
    if (typeof transform.min === 'number') numeric = Math.max(transform.min, numeric)
    if (typeof transform.max === 'number') numeric = Math.min(transform.max, numeric)
    if (typeof transform.decimals === 'number' && transform.decimals >= 0 && transform.decimals <= 10)
      numeric = Number(numeric.toFixed(transform.decimals))
    next = numeric
  } else if (transform.invert === true && typeof next === 'boolean') {
    next = !next
  }
  if (Array.isArray(transform.rules) && transform.rules.length > 0) {
    const rule = transform.rules.filter(isRule).find((candidate) => matchesRule(next, candidate))
    if (rule) return rule.result
    if (transform.defaultResult !== undefined && transform.defaultResult !== '') return transform.defaultResult
  }
  if (typeof transform.format === 'string' && transform.format.includes('{value}'))
    return transform.format.split('{value}').join(next === null || next === undefined ? '' : String(next))
  return next
}

/**
 * Convert a tag snapshot into widget property values. Invalid or missing tags
 * are ignored so a disconnected simulator cannot break preview rendering.
 */
export function resolveWidgetBindingValues(
  widget: DesignerWidget,
  snapshot: TagValueSnapshot = {},
  options?: { requireUsableQuality?: boolean },
): WidgetConfig {
  const values = (widget.bindings ?? []).reduce<WidgetConfig>((values, binding) => {
    if (!binding.property || !binding.tagId || binding.bindingType === 'WRITE' || !(binding.tagId in snapshot))
      return values
    const reading = snapshot[binding.tagId]
    if (options?.requireUsableQuality && reading) {
      const q = typeof reading.quality === 'string' ? reading.quality.trim().toUpperCase() : ''
      const isBad = !q.startsWith('GOOD') && !q.startsWith('UNCERTAIN')
      if (isBad) return values
    }
    const resolved = applyTransform(applyFormula(reading.value, reading.quality, binding, snapshot), binding)
    // No reading yet (device offline): keep the widget's static config (e.g. "--") instead of blanking it.
    if (resolved !== undefined && resolved !== null) values[binding.property] = resolved
    return values
  }, {})
  // A text template is the text source: a legacy `text` binding does not override it.
  const template = getTextTemplate(widget)
  if (template) values.text = resolveTextTemplate(template, snapshot).text
  return values
}

/**
 * Tag IDs that the given widgets read through their bindings and text templates (the same rule as
 * resolveWidgetBindingValues). Sorted and unique, so it is a stable query key
 * and the server only reads the tags that are actually on screen.
 */
export function boundTagIds(...widgetLists: Array<readonly DesignerWidget[] | undefined>): string[] {
  const tagIds = new Set<string>()
  for (const widgets of widgetLists) {
    for (const widget of widgets ?? []) {
      for (const binding of widget.bindings ?? []) {
        if (binding.property) for (const tagId of bindingReadTagIds(binding)) tagIds.add(tagId)
      }
      for (const tagId of textTemplateTagIds(getTextTemplate(widget))) tagIds.add(tagId)
      // Scripts read (and write) the tags their RUN_SCRIPT actions declare.
      for (const tagId of scriptTagIds(widget.actions)) tagIds.add(tagId)
      // HTML widgets read the tags their code names (`fine.readTag`, `data-tag`).
      for (const tagId of htmlTagRefIds(widget.config)) tagIds.add(tagId)
      // Toggle and increment actions write relative to the current value, so they read it too.
      for (const action of widget.actions ?? []) {
        const name = (action.action ?? action.type)?.trim().toUpperCase()
        const mode = (action.config as { mode?: unknown } | undefined)?.mode
        if (name === 'WRITE_TAG' && action.target && (mode === 'toggle' || mode === 'increment'))
          tagIds.add(action.target)
      }
    }
  }
  return Array.from(tagIds).sort()
}

/**
 * Properties that carry the main value of a widget, in priority order. Style and
 * behavior bindings (color, opacity, visible, disabled, …) are never the main
 * value, so a TEXT bound only to `color` keeps showing its text.
 */
const PREFERRED_BOUND_PROPERTIES = ['value', 'text', 'active', 'state', 'checked', 'running', 'open']

/** The main value among already resolved binding values (see `resolveWidgetBindingValue`). */
export function primaryBindingValue(values: WidgetConfig): unknown {
  for (const property of PREFERRED_BOUND_PROPERTIES) {
    if (property in values) return values[property]
  }
  return undefined
}

export function resolveWidgetBindingValue(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): unknown {
  return primaryBindingValue(resolveWidgetBindingValues(widget, snapshot))
}

/**
 * True when the readings (value, quality and timestamp) of every tag the widget
 * reads are the same in both snapshots. Renderers use it to skip widgets whose
 * live values did not change.
 */
export function sameBoundTagValues(
  widget: DesignerWidget,
  previous: TagValueSnapshot | undefined,
  next: TagValueSnapshot | undefined,
): boolean {
  if (previous === next) return true
  const changed = (tagId: string) => {
    const before = previous?.[tagId]
    const after = next?.[tagId]
    return (
      Boolean(before) !== Boolean(after) ||
      !Object.is(before?.value, after?.value) ||
      before?.quality !== after?.quality ||
      before?.timestamp !== after?.timestamp
    )
  }
  for (const binding of widget.bindings ?? []) {
    for (const tagId of bindingReadTagIds(binding)) if (changed(tagId)) return false
  }
  // Every tag of a text template counts, not only the first one.
  for (const tagId of textTemplateTagIds(getTextTemplate(widget))) if (changed(tagId)) return false
  for (const tagId of htmlTagRefIds(widget.config)) if (changed(tagId)) return false
  // VALUE_CHANGE watching its own tags: the widget re-renders so the event sees the change.
  for (const tagId of eventOptionsOf(actionsForEvent(widget.actions, 'VALUE_CHANGE')).tagIds ?? [])
    if (changed(tagId)) return false
  return true
}

export function tagBelongsToProject(tag: { projectId?: string }, projectId?: string): boolean {
  if (!projectId) return true
  // Responses without project metadata are already scoped by the project tags endpoint.
  return !tag.projectId || tag.projectId === projectId
}

/**
 * Evaluates the data quality of a widget from its read bindings and text template tags:
 * - 'bad': at least one bound tag reading has a quality not starting with 'GOOD' (case-insensitive)
 * - 'noValue': at least one bound tag is missing from the snapshot or its value is null/undefined
 * - 'ok': all bound tags have valid values with GOOD quality, or the widget has no read bindings.
 */
export function widgetDataQuality(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): 'ok' | 'bad' | 'noValue' {
  const readTagIds = new Set<string>()
  for (const binding of widget.bindings ?? []) {
    if (binding.tagId && binding.bindingType !== 'WRITE') {
      readTagIds.add(binding.tagId)
    }
  }
  for (const tagId of textTemplateTagIds(getTextTemplate(widget))) {
    readTagIds.add(tagId)
  }

  if (readTagIds.size === 0) return 'ok'

  let hasNoValue = false
  for (const tagId of readTagIds) {
    const reading = snapshot[tagId]
    if (!reading || reading.value === null || reading.value === undefined) {
      hasNoValue = true
      continue
    }
    const quality = reading.quality ? String(reading.quality).toUpperCase() : ''
    if (!quality.startsWith('GOOD')) {
      return 'bad'
    }
  }

  return hasNoValue ? 'noValue' : 'ok'
}
