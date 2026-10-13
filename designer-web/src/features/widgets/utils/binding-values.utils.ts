import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '../types'
import { getTextTemplate, resolveTextTemplate, textTemplateTagIds } from './text-template'
import { scriptTagIds } from './event-actions.utils'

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
    values[binding.property] = applyTransform(reading.value, binding)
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
        if (binding.property && binding.tagId && binding.bindingType !== 'WRITE') tagIds.add(binding.tagId)
      }
      for (const tagId of textTemplateTagIds(getTextTemplate(widget))) tagIds.add(tagId)
      // Scripts read (and write) the tags their RUN_SCRIPT actions declare.
      for (const tagId of scriptTagIds(widget.actions)) tagIds.add(tagId)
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
    if (binding.tagId && binding.bindingType !== 'WRITE' && changed(binding.tagId)) return false
  }
  // Every tag of a text template counts, not only the first one.
  for (const tagId of textTemplateTagIds(getTextTemplate(widget))) if (changed(tagId)) return false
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
