import type { CSSProperties, KeyboardEvent } from 'react'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../constants/runtime-controls.constants'
import type { DesignerWidget } from '../types'
import { basicFontStyle, formatWidgetNumber, widgetText as text } from './widget-values.utils'

export function optionList(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return []
  return value.flatMap((option) => {
    if (typeof option === 'string' || typeof option === 'number') {
      const normalized = String(option)
      return [{ label: normalized, value: normalized }]
    }
    if (!option || typeof option !== 'object') return []
    const record = option as Record<string, unknown>
    const normalizedValue = String(record.value ?? record.label ?? '')
    return normalizedValue ? [{ label: text(record.label, normalizedValue), value: normalizedValue }] : []
  })
}

/** Faded look of a disabled control (static or bound `disabled`). */
export function disabledClass(config: Record<string, unknown>): string {
  return config.disabled === true ? ' opacity-60' : ''
}

/** Field styling shared by the input-like widgets (only keys that are set override the theme). */
export function fieldStyle(config: Record<string, unknown>): CSSProperties {
  const bg = typeof config.background === 'string' ? config.background : undefined
  const border = typeof config.borderColor === 'string' ? config.borderColor : undefined
  const radius = typeof config.radius === 'number' ? config.radius : undefined
  const borderStyle =
    border && isGradientPaint(border)
      ? paintToCss(border, 'border', { radius: radius ?? 6, innerBackground: bg ?? 'var(--hmi-surface)' })
      : { borderColor: border }
  return {
    // Native <input>/<textarea> cannot reliably clip text over an opaque field background: use fallback colour.
    color: typeof config.textColor === 'string' ? paintFallbackColor(config.textColor) : undefined,
    ...basicFontStyle(config),
    background: bg,
    ...borderStyle,
    borderRadius: radius,
  }
}

/** Accessible name of a runtime control: its label, else the widget name, else `fallback`. */
export function controlName(widget: DesignerWidget, fallback: string): string {
  return text(widget.config.label) || widget.name || fallback
}

/** Hit target, focus ring and pending look of a runtime control (E10). */
export function runtimeControlClass(writePending?: boolean): string {
  return cn(RUNTIME_HIT_TARGET_CLASS, RUNTIME_FOCUS_CLASS, 'cursor-pointer', writePending && 'opacity-70')
}

/** `base` plus the runtime control classes when the control is interactive; `base` untouched otherwise. */
export function withRuntimeControl(base: string, interactive: boolean, writePending?: boolean): string {
  return interactive ? cn(base, runtimeControlClass(writePending)) : base
}

/** Click, Space and Enter run `onPress`, for an element with a widget role (not a native button). */
export function pressHandlers(onPress: () => void) {
  return {
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      onPress()
    },
  }
}

export function finiteOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Value of an operator input: the widget's decimals when set, else the number as typed (no default rounding). */
export function inputNumber(value: number, decimals: unknown) {
  return typeof decimals === 'number' ? formatWidgetNumber(value, decimals) : String(value)
}

/** `maxLength` of a text field: a positive `config.maxLength`, else none. */
export function fieldMaxLength(config: Record<string, unknown>): number | undefined {
  return typeof config.maxLength === 'number' && config.maxLength > 0 ? config.maxLength : undefined
}

/** Values checked in a checkbox group: an array, a comma list, else the single value (or first option). */
export function checkedValues(value: unknown, configValue: unknown, firstOption: string | undefined): string[] {
  return Array.isArray(value)
    ? value.map(String)
    : Array.isArray(configValue)
      ? configValue.map(String)
      : typeof value === 'string' && value.includes(',')
        ? value.split(',').map((s) => s.trim())
        : [String(value ?? configValue ?? firstOption ?? '')]
}

/** Badge text of a navigation button: hidden when empty (or zero unless `hideZeroBadge` is false), capped at 99+. */
export function navigationBadgeText(badgeVal: unknown, hideZeroBadge: unknown): string | null {
  if (badgeVal === undefined || badgeVal === null || badgeVal === '') return null
  const num = Number(badgeVal)
  if (!Number.isFinite(num)) return String(badgeVal)
  if (num === 0 && hideZeroBadge !== false) return null
  return num > 99 ? '99+' : String(num)
}
