import {
  actionsForEvent,
  DEFAULT_KEY_NAME,
  DEFAULT_REPEAT_INTERVAL_MS,
  normalizeEventName,
  type EventActionType,
} from '@/features/widgets/utils/event-actions.utils'
import type { WidgetAction } from '@/features/widgets/types'
import { randomUuid } from '@/utils/uuid.utils'

/** Client id for a new action (the server keeps UUIDs it is given). */
export function newActionId(): string {
  return randomUuid()
}

/** Stable key of an action in a list (actions loaded without an id get one from their position). */
export function actionKey(action: WidgetAction, event: string, index: number): string {
  return action.id ?? `${event}:${index}`
}

/**
 * Actions with the chain of `event` replaced by `chain`, renumbered 0..n-1.
 * Event options (tagIds, debounce, interval) of the chain are kept on every action.
 */
export function replaceEventChain(
  actions: readonly WidgetAction[] | undefined,
  event: string,
  chain: readonly WidgetAction[],
): WidgetAction[] {
  const others = (actions ?? []).filter((action) => normalizeEventName(action.event) !== event)
  return [...others, ...chain.map((action, index) => ({ ...action, event, sortOrder: index }))]
}

/** `list` with the item at `from` moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

// `alarmIds` is not copied: it is also the ACK_ALARMS list, so an alarm event filter stays on the first action.
const EVENT_OPTION_KEYS = ['tagIds', 'debounceMs', 'intervalMs'] as const

/** Event options of a chain, copied onto a new or changed action of that chain. */
export function eventOptionsConfig(chain: readonly WidgetAction[]): Record<string, unknown> {
  const config = (chain[0]?.config ?? {}) as Record<string, unknown>
  return Object.fromEntries(
    EVENT_OPTION_KEYS.filter((key) => config[key] !== undefined).map((key) => [key, config[key]]),
  )
}

/** Sets event options on every action of the chain (`undefined` removes an option). */
export function withEventOptions(chain: readonly WidgetAction[], patch: Record<string, unknown>): WidgetAction[] {
  return chain.map((action) => {
    const config = { ...((action.config ?? {}) as Record<string, unknown>), ...patch }
    for (const [key, value] of Object.entries(patch)) if (value === undefined) delete config[key]
    return { ...action, config }
  })
}

/** A new action of `type` in the chain of `event`; a KEY action starts on Enter. */
export function createAction(
  type: EventActionType,
  event: string,
  chain: readonly WidgetAction[],
  defaults: { target?: string; scriptId?: string; scriptFunction?: string; locale?: string } = {},
): WidgetAction {
  const action = createActionOfType(type, event, chain, defaults)
  return event === 'KEY' ? { ...action, config: { ...action.config, key: DEFAULT_KEY_NAME } } : action
}

function createActionOfType(
  type: EventActionType,
  event: string,
  chain: readonly WidgetAction[],
  defaults: { target?: string; scriptId?: string; scriptFunction?: string; locale?: string },
): WidgetAction {
  const options = eventOptionsConfig(chain)
  // The server requires the repeat interval on every WHILE_PRESSED action.
  if (event === 'WHILE_PRESSED' && options.intervalMs === undefined) options.intervalMs = DEFAULT_REPEAT_INTERVAL_MS
  const base = { id: newActionId(), event, action: type, target: null as string | null }
  if (type === 'WRITE_TAG')
    return { ...base, target: defaults.target ?? null, config: { ...options, mode: 'set', value: 1 } }
  if (type === 'RUN_SCRIPT')
    return {
      ...base,
      config: { ...options, assetId: defaults.scriptId ?? '', function: defaults.scriptFunction ?? '' },
    }
  if (type === 'NOTIFY') return { ...base, config: { ...options, message: '', tone: 'info' } }
  if (type === 'SET_LANGUAGE')
    return { ...base, config: defaults.locale ? { ...options, locale: defaults.locale } : options }
  if (type === 'FOCUS_3D')
    return {
      ...base,
      target: defaults.target ?? null,
      // PART_CLICK gets config.partKey from Model3DPartInteraction; other events start at Home so the action is valid right away.
      config: event === 'PART_CLICK' ? options : { ...options, view: 'home' },
    }
  if (type === 'CLOSE_POPUP' || type === 'ACK_ALARMS') return { ...base, config: options }
  return { ...base, target: defaults.target ?? null, config: options }
}

/** Chains of `events` (and of any other event the actions use), in run order. */
export function chainsOf(actions: readonly WidgetAction[] | undefined, events: readonly string[]) {
  const used = [...new Set((actions ?? []).map((action) => normalizeEventName(action.event)))]
  const all = [...events, ...used.filter((event) => !events.includes(event))]
  return all.map((event) => ({ event, chain: actionsForEvent(actions, event) }))
}

/** "true"/"false" and numbers keep their type; anything else is text. */
export function parseLiteral(text: string): number | boolean | string {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  const numeric = Number(trimmed)
  return trimmed !== '' && Number.isFinite(numeric) ? numeric : text
}
