import type { DesignerWidget, TagWriteValue, WidgetBinding, WidgetConfig } from '../types'

/** Widget types whose own control can write the tag bound to `value` (BUTTON/PUSH_BUTTON only when momentary). */
export const WRITABLE_CONTROL_TYPES: readonly string[] = [
  'SWITCH',
  'CHECKBOX',
  'RADIO',
  'RADIO_GROUP',
  'SELECT',
  'TOGGLE_BUTTON',
  'NUMERIC_INPUT',
  'TEXT_INPUT',
  'SLIDER',
  'ROCKER_BUTTON',
  'BUTTON',
  'PUSH_BUTTON',
]

const MOMENTARY_TYPES = ['BUTTON', 'PUSH_BUTTON']

/** True when the widget is a control that writes its value itself (see `WRITABLE_CONTROL_TYPES`). */
export function isWritableControl(widget: Pick<DesignerWidget, 'type' | 'config'>): boolean {
  const type = widget.type.toUpperCase()
  if (!WRITABLE_CONTROL_TYPES.includes(type)) return false
  return !MOMENTARY_TYPES.includes(type) || widget.config.behavior === 'momentary'
}

/** The WRITE or TWO_WAY binding of the widget's `value` with a tag, if any. */
export function findWriteBinding(widget: Pick<DesignerWidget, 'bindings'>): WidgetBinding | undefined {
  return widget.bindings?.find(
    (binding) =>
      (binding.bindingType === 'WRITE' || binding.bindingType === 'TWO_WAY') &&
      binding.property === 'value' &&
      Boolean(binding.tagId),
  )
}

function transformOf(binding: WidgetBinding): WidgetConfig {
  return binding.transform ?? binding.config ?? {}
}

/** False when the binding maps values through rules or a text format, which cannot be inverted. */
export function isBindingWritable(binding: WidgetBinding): boolean {
  const transform = transformOf(binding)
  if (Array.isArray(transform.rules) && transform.rules.length > 0) return false
  return !(typeof transform.format === 'string' && transform.format !== '')
}

/** Rounds away floating point noise such as 2.9999999999999996. */
function tidy(value: number): number {
  return Number(value.toPrecision(12))
}

function numericString(value: string): number | undefined {
  const numeric = Number(value)
  return value.trim() !== '' && Number.isFinite(numeric) ? numeric : undefined
}

/** Inverse of the numeric part of `applyTransform`: tag = (ui - offset) / (multiplier · scale). */
function toTagNumber(transform: WidgetConfig, ui: number): number | undefined {
  if (!Number.isFinite(ui)) return undefined
  const multiplier = typeof transform.multiplier === 'number' ? transform.multiplier : 1
  const scale = typeof transform.scale === 'number' ? transform.scale : 1
  const offset = typeof transform.offset === 'number' ? transform.offset : 0
  const factor = multiplier * scale
  if (factor === 0 || !Number.isFinite(factor)) return undefined
  const result = tidy((ui - offset) / factor)
  return Number.isFinite(result) ? result : undefined
}

function toBoolean(ui: unknown): boolean | undefined {
  if (typeof ui === 'boolean') return ui
  if (typeof ui === 'number') return Number.isFinite(ui) ? ui !== 0 : undefined
  if (typeof ui === 'string') {
    const normalized = ui.trim().toLowerCase()
    if (normalized === 'true') return true
    if (normalized === 'false') return false
    const numeric = numericString(ui)
    return numeric === undefined ? undefined : numeric !== 0
  }
  return undefined
}

/**
 * Tag value to write for a value shown in the UI, the inverse of the binding
 * transform: numbers go through `(ui - offset) / (multiplier · scale)`,
 * booleans through `invert`. The current tag value decides the type: a number
 * tag gets 1/0 for a boolean and a number for a numeric string, a boolean tag
 * gets `!== 0` for numbers. `undefined` when the binding cannot be inverted
 * (rules, format) or the value cannot be converted.
 */
export function toTagWriteValue(
  binding: WidgetBinding,
  uiValue: unknown,
  currentTagValue: unknown,
): TagWriteValue | undefined {
  if (!isBindingWritable(binding)) return undefined
  const transform = transformOf(binding)
  const invert = (value: boolean) => (transform.invert === true ? !value : value)
  if (typeof currentTagValue === 'number') {
    if (typeof uiValue === 'boolean') return uiValue ? 1 : 0
    if (typeof uiValue === 'number') return toTagNumber(transform, uiValue)
    if (typeof uiValue === 'string') {
      const numeric = numericString(uiValue)
      return numeric === undefined ? undefined : toTagNumber(transform, numeric)
    }
    return undefined
  }
  if (typeof currentTagValue === 'boolean') {
    const value = toBoolean(uiValue)
    return value === undefined ? undefined : invert(value)
  }
  if (typeof currentTagValue === 'string') {
    if (typeof uiValue === 'string') return uiValue
    return typeof uiValue === 'number' || typeof uiValue === 'boolean' ? String(uiValue) : undefined
  }
  // Unknown tag type (not read yet, or a WRITE-only binding): keep the UI type.
  if (typeof uiValue === 'number') return toTagNumber(transform, uiValue)
  if (typeof uiValue === 'boolean') return invert(uiValue)
  return typeof uiValue === 'string' ? uiValue : undefined
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** `value` within `config.min`/`config.max` and rounded to `config.step` (counted from `min`, else 0). */
export function clampWriteValue(config: WidgetConfig, value: number): number {
  const min = finiteNumber(config.min)
  const max = finiteNumber(config.max)
  const step = finiteNumber(config.step)
  const clamp = (next: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next))
  let next = clamp(value)
  if (step !== undefined && step > 0) {
    const base = min ?? 0
    let stepped = tidy(Math.round((next - base) / step) * step + base)
    // A max that is not on the step grid: take the last step below it, like a range input.
    if (max !== undefined && stepped > max) stepped = tidy(stepped - step)
    next = clamp(stepped)
  }
  return next
}

/** True when a number (or numeric string) lies within `config.min`/`config.max`; other values always pass. */
export function isWithinWriteLimits(config: WidgetConfig, value: unknown): boolean {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' ? numericString(value) : undefined
  if (numeric === undefined) return true
  const min = finiteNumber(config.min)
  const max = finiteNumber(config.max)
  return (min === undefined || numeric >= min) && (max === undefined || numeric <= max)
}
