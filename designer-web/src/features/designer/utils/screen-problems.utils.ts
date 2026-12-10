import type { DesignerWidget, WidgetBinding } from '@/features/widgets/types'
import { formulaTagsOf } from '@/features/widgets/utils/binding-values.utils'
import { WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import { SCADA_LEVEL_KEY } from '@/features/widgets/utils/scada-tank-level.utils'
import { getTagTypeCategory, type TagOption } from './tag-picker.utils'

/**
 * Binding problems of the open screen, listed in the Problems tab before the
 * project goes to the plant:
 * - `brokenTag`: a binding, formula, write, script, event or popup parameter names a tag that no longer exists;
 * - `writeReadOnly`: a WRITE/TWO_WAY binding to a read-only tag;
 * - `typeMismatch`: a text tag drives a numeric or on/off property without a formula or value rules;
 * - `emptyBinding`: a binding row with no tag chosen;
 * - `unbound`: a value display or control with no tag at all.
 */
export type ScreenProblemKind = 'brokenTag' | 'writeReadOnly' | 'typeMismatch' | 'emptyBinding' | 'unbound'

export type ScreenProblemSeverity = 'error' | 'warning' | 'info'

export interface ScreenProblem {
  kind: ScreenProblemKind
  severity: ScreenProblemSeverity
  widgetId: string
  /** Bound property, formula variable (`property.name`) or event, when known. */
  detail?: string
  /** Tag concerned (its id when it no longer exists). */
  tagId?: string
}

export const SCREEN_PROBLEM_SEVERITY: Readonly<Record<ScreenProblemKind, ScreenProblemSeverity>> = {
  brokenTag: 'error',
  writeReadOnly: 'error',
  typeMismatch: 'warning',
  emptyBinding: 'warning',
  unbound: 'info',
}

const SEVERITY_ORDER: Readonly<Record<ScreenProblemSeverity, number>> = { error: 0, warning: 1, info: 2 }

/** Properties read as numbers by the renderers (levels, motion, ranges, sizes). */
const NUMERIC_PROPERTIES = new Set([
  'fillLevel',
  'opacity',
  'moveX',
  'moveY',
  'rotate',
  'scale',
  'strokeWidth',
  'flowValue',
  'flowSpeed',
  'min',
  'max',
  'gaugeLow',
  'gaugeHigh',
  SCADA_LEVEL_KEY,
])

/** Properties read as on/off: a text tag ("false", "0") would always be truthy. */
const BOOLEAN_PROPERTIES = new Set([
  'visible',
  'blink',
  'spin',
  'disabled',
  'flowing',
  'flowReverse',
  'running',
  'open',
  'alarm',
  'animActive',
])

/** Types whose `value` is a number (bar level, trend). */
const NUMERIC_VALUE_TYPES = new Set(['PROGRESS_BAR', 'REALTIME_TREND', 'SLIDER'])

/** Value displays: useless without a tag. */
const DATA_TYPES = new Set(['NUMERIC_VALUE', 'PROGRESS_BAR', 'REALTIME_TREND'])

/** Momentary buttons usually act through their events, so they are not required to have a tag. */
const CONTROL_TYPES = new Set(WRITABLE_CONTROL_TYPES.filter((type) => type !== 'BUTTON' && type !== 'PUSH_BUTTON'))

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && Boolean(item)) : []
}

function transformOf(binding: WidgetBinding) {
  return record(binding.transform ?? binding.config)
}

/** True when the binding converts the tag value itself (formula or value rules). */
function convertsValue(binding: WidgetBinding): boolean {
  const transform = transformOf(binding)
  return (
    (typeof transform.formula === 'string' && transform.formula.trim() !== '') ||
    (Array.isArray(transform.rules) && transform.rules.length > 0)
  )
}

function expectsNumber(widget: DesignerWidget, property: string): boolean {
  if (NUMERIC_PROPERTIES.has(property)) return true
  if (property !== 'value') return false
  const type = widget.type.toUpperCase()
  return NUMERIC_VALUE_TYPES.has(type) || (type === 'ICON' && widget.config.iconSet === 'gauge')
}

/** True when the widget shows or sets a value and so should be bound to a tag. */
function needsTag(widget: DesignerWidget): boolean {
  const type = widget.type.toUpperCase()
  if (DATA_TYPES.has(type) || CONTROL_TYPES.has(type)) return true
  if (type !== 'ICON') return false
  const config = widget.config ?? {}
  return config.iconStatusEnabled === true || typeof config.iconLevelProperty === 'string' || config.iconSet === 'gauge'
}

/** Tag ids a widget names on purpose: bindings, formulas, writes, scripts, event watches and popup parameters. */
function strictReferences(widget: DesignerWidget): Array<{ tagId: string; detail?: string }> {
  const references: Array<{ tagId: string; detail?: string }> = []
  for (const binding of widget.bindings ?? []) {
    if (binding.tagId) references.push({ tagId: binding.tagId, detail: binding.property })
    for (const [name, tagId] of Object.entries(formulaTagsOf(binding)))
      references.push({ tagId, detail: `${binding.property ?? ''}.${name}` })
  }
  for (const action of widget.actions ?? []) {
    const name = (action.action ?? action.type ?? '').toUpperCase()
    const config = record(action.config)
    if (name === 'WRITE_TAG' && action.target) references.push({ tagId: action.target, detail: action.event })
    if (name === 'RUN_SCRIPT')
      for (const tagId of [...strings(config.readTagIds), ...strings(config.writeTagIds)])
        references.push({ tagId, detail: action.event })
    if (name === 'OPEN_POPUP')
      for (const tagId of Object.values(record(config.tagMap)))
        if (typeof tagId === 'string' && tagId) references.push({ tagId, detail: action.event })
    for (const tagId of strings(config.tagIds)) references.push({ tagId, detail: action.event })
  }
  return references
}

function isReadOnly(tag: TagOption): boolean {
  const access = tag.access?.toUpperCase()
  return access !== undefined && access !== 'WRITE' && access !== 'READ_WRITE'
}

/**
 * Problems of `widgets` against the project's `tags`. Without `tags` (still
 * loading or failed) only the checks that need no tag list run, so a missing
 * list never reports every binding as broken.
 */
export function findScreenProblems(
  widgets: readonly DesignerWidget[],
  tags: readonly TagOption[] | undefined,
): ScreenProblem[] {
  const tagById = new Map((tags ?? []).map((tag) => [tag.id.toLowerCase(), tag]))
  const problems: ScreenProblem[] = []
  const add = (kind: ScreenProblemKind, widgetId: string, extra: Pick<ScreenProblem, 'detail' | 'tagId'> = {}) =>
    problems.push({ kind, severity: SCREEN_PROBLEM_SEVERITY[kind], widgetId, ...extra })

  for (const widget of widgets) {
    const bindings = widget.bindings ?? []

    if (tags) {
      const seen = new Set<string>()
      for (const reference of strictReferences(widget)) {
        const key = `${reference.tagId.toLowerCase()}|${reference.detail ?? ''}`
        if (tagById.has(reference.tagId.toLowerCase()) || seen.has(key)) continue
        seen.add(key)
        add('brokenTag', widget.id, reference)
      }
    }

    for (const binding of bindings) {
      if (!binding.tagId) {
        if (binding.property) add('emptyBinding', widget.id, { detail: binding.property })
        continue
      }
      const tag = tagById.get(binding.tagId.toLowerCase())
      if (!tag || !binding.property) continue
      const writes = binding.bindingType === 'WRITE' || binding.bindingType === 'TWO_WAY'
      if (writes && isReadOnly(tag)) add('writeReadOnly', widget.id, { detail: binding.property, tagId: tag.id })
      if (
        !writes &&
        getTagTypeCategory(tag.dataType) === 'STRING' &&
        !convertsValue(binding) &&
        (expectsNumber(widget, binding.property) || BOOLEAN_PROPERTIES.has(binding.property))
      )
        add('typeMismatch', widget.id, { detail: binding.property, tagId: tag.id })
    }

    if (needsTag(widget) && !bindings.some((binding) => binding.tagId) && !(widget.actions ?? []).length) {
      // Charts, tables and text templates name their tags inside the config.
      const ids = JSON.stringify(widget.config ?? {}).match(UUID_RE) ?? []
      // Without the tag list any id may be a tag.
      if (!ids.some((id) => !tags || tagById.has(id.toLowerCase()))) add('unbound', widget.id)
    }
  }

  return problems
    .map((problem, index) => ({ problem, index }))
    .sort((a, b) => SEVERITY_ORDER[a.problem.severity] - SEVERITY_ORDER[b.problem.severity] || a.index - b.index)
    .map(({ problem }) => problem)
}
