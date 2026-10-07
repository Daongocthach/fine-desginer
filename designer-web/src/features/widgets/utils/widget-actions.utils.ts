import type { WidgetAction } from '../types'

export const WIDGET_EVENT_CLICK = 'CLICK'
export const WIDGET_ACTION_NAVIGATE_SCREEN = 'NAVIGATE_SCREEN'
export const WIDGET_ACTION_OPEN_POPUP = 'OPEN_POPUP'
export const WIDGET_ACTION_CLOSE_POPUP = 'CLOSE_POPUP'
/** Writes a value to the tag in `target` (see `WriteTagActionConfig`). */
export const WIDGET_ACTION_WRITE_TAG = 'WRITE_TAG'

export type WriteTagMode = 'set' | 'toggle' | 'increment'

export interface WriteTagActionConfig {
  mode?: WriteTagMode
  /** Value of `set`; step of `increment` (default 1). */
  value?: number | boolean | string
  /** Bounds of `increment` results; the server enforces the same limits. */
  min?: number
  max?: number
  /** Ask the operator before writing. */
  confirm?: boolean
  /** Text of the confirmation; a default text when empty. */
  confirmMessage?: string
}

/**
 * Value a WRITE_TAG action sends, from its config and the tag's current value;
 * `undefined` when there is nothing valid to write.
 */
export function writeTagActionValue(
  config: WriteTagActionConfig | undefined,
  current: unknown,
): number | boolean | string | undefined {
  const mode = config?.mode ?? 'set'
  if (mode === 'toggle') {
    if (typeof current === 'boolean') return !current
    if (typeof current === 'number') return current === 0 ? 1 : 0
    return true
  }
  if (mode === 'increment') {
    const step = typeof config?.value === 'number' ? config.value : Number(config?.value ?? 1)
    const base = typeof current === 'number' ? current : Number(current ?? 0)
    if (!Number.isFinite(step) || !Number.isFinite(base)) return undefined
    const sum = base + step
    let next = sum
    if (typeof config?.max === 'number' && Number.isFinite(config.max)) next = Math.min(config.max, next)
    if (typeof config?.min === 'number' && Number.isFinite(config.min)) next = Math.max(config.min, next)
    // Clamped back to the current value (already at the bound): nothing to write.
    return next !== sum && next === base ? undefined : next
  }
  const value = config?.value
  return typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string' ? value : undefined
}

function normalizeActionName(value?: string) {
  return value?.trim().toUpperCase()
}

export function getWidgetActionName(action?: WidgetAction) {
  return normalizeActionName(action?.action ?? action?.type)
}

export function isClickScreenAction(action: WidgetAction) {
  if (normalizeActionName(action.event) !== WIDGET_EVENT_CLICK) return false
  return [
    WIDGET_ACTION_NAVIGATE_SCREEN,
    WIDGET_ACTION_OPEN_POPUP,
    WIDGET_ACTION_CLOSE_POPUP,
    WIDGET_ACTION_WRITE_TAG,
  ].includes(getWidgetActionName(action) ?? '')
}

export function findClickScreenAction(actions?: WidgetAction[]) {
  return actions?.find(isClickScreenAction)
}
