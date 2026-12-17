/**
 * One event model for widgets and screens: an event runs an
 * ordered chain of actions, and running a script is one of them (RUN_SCRIPT).
 *
 * Copy of designer-server/src/hmi-core/script-actions.ts (same rules); both
 * are tested against the shared fixture `event-actions.fixtures.json`.
 */
import type { DesignerWidget, WidgetAction } from '../types'

/**
 * PART_CLICK: a part of the widget was clicked (MODEL_3D); the action's `config.partKey` names the part.
 * PRESS / RELEASE: pointer down / up (RELEASE always follows a PRESS: pointer up or cancel, focus or
 * page lost, widget removed). WHILE_PRESSED: every `config.intervalMs` while held, first run at press.
 * KEY: a key was pressed inside the widget's frame (child inputs included); the action's `config.key` names it.
 */
export const WIDGET_EVENTS = [
  'CLICK',
  'LOAD',
  'VALUE_CHANGE',
  'INPUT_CHANGE',
  'TIMER',
  'PART_CLICK',
  'PRESS',
  'RELEASE',
  'WHILE_PRESSED',
  'KEY',
] as const
/**
 * CONNECTION_LOST / CONNECTION_RESTORED: the live data went stale / fresh again.
 * ALARM_RAISED / ALARM_CLEARED: an alarm became active / inactive (`config.alarmIds` filter; empty = any).
 */
export const SCREEN_EVENTS = [
  'SCREEN_OPEN',
  'SCREEN_CLOSE',
  'TIMER',
  'CONNECTION_LOST',
  'CONNECTION_RESTORED',
  'ALARM_RAISED',
  'ALARM_CLEARED',
] as const
export const ACTION_TYPES = [
  'NAVIGATE_SCREEN',
  'OPEN_POPUP',
  'CLOSE_POPUP',
  'WRITE_TAG',
  'RUN_SCRIPT',
  // SCADA actions (runtime only): acknowledge alarms, show a message, change the runtime language, focus 3D camera.
  'ACK_ALARMS',
  'NOTIFY',
  'SET_LANGUAGE',
  'FOCUS_3D',
] as const

export type WidgetEvent = (typeof WIDGET_EVENTS)[number]
export type ScreenEvent = (typeof SCREEN_EVENTS)[number]
export type AnyEvent = WidgetEvent | ScreenEvent
export type EventActionType = (typeof ACTION_TYPES)[number]

/** Events a widget can have in the designer (TIMER belongs to screens). */
export const DESIGNER_WIDGET_EVENTS = [
  'CLICK',
  'LOAD',
  'VALUE_CHANGE',
  'INPUT_CHANGE',
  'PRESS',
  'RELEASE',
  'WHILE_PRESSED',
  'KEY',
] as const

/** Keys a KEY action can name (`config.key`); any single printable character is valid too. */
export const KEY_NAMES = [
  'Enter',
  'Escape',
  'Tab',
  'Delete',
  'Backspace',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
] as const
export type KeyName = (typeof KEY_NAMES)[number]
/** Default key of a new KEY action. */
export const DEFAULT_KEY_NAME: KeyName = 'Enter'

export const LEGACY_SCRIPT_KEYS = ['scriptAssetId', 'scriptFunction', 'scriptEvent'] as const
export const MIN_TIMER_INTERVAL_MS = 1000
export const DEFAULT_VALUE_CHANGE_DEBOUNCE_MS = 250
/** WHILE_PRESSED repeat interval (`config.intervalMs`). */
export const MIN_REPEAT_INTERVAL_MS = 100
export const MAX_REPEAT_INTERVAL_MS = 10000
export const DEFAULT_REPEAT_INTERVAL_MS = 250
export const NOTIFY_TONES = ['info', 'success', 'warning', 'error'] as const
export type NotifyTone = (typeof NOTIFY_TONES)[number]
export const MAX_NOTIFY_MESSAGE_LENGTH = 500
/** FOCUS_3D defaults and bounds. */
export const DEFAULT_FOCUS_3D_DURATION_MS = 700
export const MIN_FOCUS_3D_DURATION_MS = 0
export const MAX_FOCUS_3D_DURATION_MS = 10_000
export const DEFAULT_FOCUS_3D_DISTANCE = 1
export const MIN_FOCUS_3D_DISTANCE = 0.1
export const MAX_FOCUS_3D_DISTANCE = 10
export const MAX_FOCUS_3D_PART_KEY_LENGTH = 200

const EVENT_ALIASES: Record<string, string> = { ONCLICK: 'CLICK', ONLOAD: 'LOAD' }
const ACTION_ALIASES: Record<string, EventActionType> = {
  NAVIGATE: 'NAVIGATE_SCREEN',
  NAVIGATESCREEN: 'NAVIGATE_SCREEN',
  OPENPOPUP: 'OPEN_POPUP',
  CLOSEPOPUP: 'CLOSE_POPUP',
  WRITETAG: 'WRITE_TAG',
  RUNSCRIPT: 'RUN_SCRIPT',
  ACKALARMS: 'ACK_ALARMS',
  ACKNOWLEDGEALARMS: 'ACK_ALARMS',
  TOAST: 'NOTIFY',
  SETLANGUAGE: 'SET_LANGUAGE',
  SETLOCALE: 'SET_LANGUAGE',
  FOCUS3D: 'FOCUS_3D',
}

export function normalizeEventName(value: unknown): string {
  const upper = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_')
  return EVENT_ALIASES[upper] ?? upper
}

export function normalizeActionType(value: unknown): string {
  const upper = String(value ?? '')
    .trim()
    .toUpperCase()
  return ACTION_ALIASES[upper.replace(/[_\s-]+/g, '')] ?? upper.replace(/[\s-]+/g, '_')
}

export interface RunScriptConfig {
  assetId: string
  function: string
  args?: Record<string, unknown>
  /** Tags the script reads with `ctx.readTag`; the page subscribes to them. */
  readTagIds?: string[]
  /** Tags the script may write with `ctx.writeTag`; other writes are refused. */
  writeTagIds?: string[]
}

/** Event options stored on the actions of the event (the first action of the chain wins). */
export interface EventOptions {
  /** VALUE_CHANGE: tags to watch; empty = every binding. */
  tagIds?: string[]
  debounceMs?: number
  /** TIMER; WHILE_PRESSED (repeat interval) */
  intervalMs?: number
  /** ALARM_RAISED / ALARM_CLEARED: alarms to watch; empty = every alarm. */
  alarmIds?: string[]
  /** CLICK / INPUT_CHANGE: ask the operator before the whole chain runs. */
  confirm?: EventConfirm
}

/** Confirmation asked before an event's chain runs (stored as `config.confirm` of the chain's first action). */
export interface EventConfirm {
  enabled: boolean
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
}

/** Events whose chain may ask for confirmation (operator-triggered, one-shot). */
export const CONFIRMABLE_EVENTS = ['CLICK', 'INPUT_CHANGE'] as const
export const MAX_CONFIRM_TEXT_LENGTH = 300

export function isConfirmableEvent(event: string): boolean {
  return (CONFIRMABLE_EVENTS as readonly string[]).includes(event)
}

function trimmed(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, MAX_CONFIRM_TEXT_LENGTH) : undefined
}

/** Parses `config.confirm`; undefined unless enabled. A blank message falls back to the dialog's default text. */
export function parseEventConfirm(value: unknown): EventConfirm | undefined {
  const raw = record(value)
  if (raw.enabled !== true) return undefined
  return {
    enabled: true,
    title: trimmed(raw.title),
    message: trimmed(raw.message) ?? '',
    confirmLabel: trimmed(raw.confirmLabel),
    cancelLabel: trimmed(raw.cancelLabel),
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

export function actionTypeOf(action: Pick<WidgetAction, 'action' | 'type'>): string {
  return normalizeActionType(action.action ?? action.type)
}

export function runScriptTarget(action: WidgetAction): { assetId: string; function: string } | undefined {
  if (actionTypeOf(action) !== 'RUN_SCRIPT') return undefined
  const config = record(action.config)
  return typeof config.assetId === 'string' && config.assetId
    ? { assetId: config.assetId, function: typeof config.function === 'string' ? config.function : '' }
    : undefined
}

export function widgetHasHtml(config: Record<string, unknown>, type?: string): boolean {
  return (
    (typeof config.htmlSource === 'string' && config.htmlSource.trim() !== '') ||
    (typeof config.htmlAssetId === 'string' && config.htmlAssetId !== '') ||
    type?.toUpperCase() === 'HTML'
  )
}

export function legacyScriptEvents(scriptEvent: unknown, hasHtml: boolean): WidgetEvent[] {
  if (scriptEvent === 'onLoad') return ['LOAD']
  if (scriptEvent === 'onChange') return hasHtml ? ['VALUE_CHANGE', 'INPUT_CHANGE'] : ['VALUE_CHANGE']
  return ['CLICK']
}

export function hasLegacyScriptKeys(config: unknown): boolean {
  const object = record(config)
  return LEGACY_SCRIPT_KEYS.some((key) => key in object)
}

export interface LegacyScriptMigration {
  config: Record<string, unknown>
  added: WidgetAction[]
  changed: boolean
}

/**
 * Legacy script keys → RUN_SCRIPT actions: onClick → CLICK, onLoad → LOAD,
 * onChange → VALUE_CHANGE (+ INPUT_CHANGE with HTML). Idempotent.
 */
export function migrateLegacyScript(widget: {
  type?: string
  config?: unknown
  actions?: readonly WidgetAction[]
}): LegacyScriptMigration {
  const source = record(widget.config)
  if (!hasLegacyScriptKeys(source)) return { config: source, added: [], changed: false }
  const config: Record<string, unknown> = { ...source }
  for (const key of LEGACY_SCRIPT_KEYS) delete config[key]
  const assetId = typeof source.scriptAssetId === 'string' ? source.scriptAssetId.trim() : ''
  const fn = typeof source.scriptFunction === 'string' ? source.scriptFunction.trim() : ''
  if (!assetId || !fn) return { config, added: [], changed: true }
  const actions = [...(widget.actions ?? [])]
  const added: WidgetAction[] = []
  for (const event of legacyScriptEvents(source.scriptEvent, widgetHasHtml(source, widget.type))) {
    const sameEvent = [...actions, ...added].filter((action) => normalizeEventName(action.event) === event)
    const exists = sameEvent.some((action) => {
      const target = runScriptTarget(action)
      return target?.assetId === assetId && target.function === fn
    })
    if (exists) continue
    const sortOrder =
      sameEvent.reduce(
        (max, action) => Math.max(max, typeof action.sortOrder === 'number' ? action.sortOrder : 0),
        -1,
      ) + 1
    added.push({ event, action: 'RUN_SCRIPT', target: null, config: { assetId, function: fn }, sortOrder })
  }
  return { config, added, changed: true }
}

/** Actions sorted by `sortOrder`, ties keep their position. */
export function sortActions<T extends { sortOrder?: number }>(actions: readonly T[]): T[] {
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => (a.action.sortOrder ?? 0) - (b.action.sortOrder ?? 0) || a.index - b.index)
    .map((item) => item.action)
}

/**
 * Widget with the legacy script keys converted into actions. Applied when a
 * widget enters the app (designer load, preview, runtime snapshot), so old
 * screens and releases run through the same event engine.
 */
export function withMigratedScript<T extends DesignerWidget>(widget: T): T {
  const migration = migrateLegacyScript(widget)
  if (!migration.changed) return widget
  return { ...widget, config: migration.config, actions: [...(widget.actions ?? []), ...migration.added] }
}

/** Chain of `event`, in run order. */
export function actionsForEvent(actions: readonly WidgetAction[] | undefined, event: string): WidgetAction[] {
  return sortActions((actions ?? []).filter((action) => normalizeEventName(action.event) === event))
}

/** Key a KEY action waits for (`config.key`), or undefined when unset. */
export function actionKeyName(action: WidgetAction): string | undefined {
  const key = record(action.config).key
  return typeof key === 'string' && key ? key : undefined
}

/** KEY name (see KEY_NAMES) or one printable character (not a control character). */
export function isValidKeyName(name: unknown): name is string {
  if (typeof name !== 'string') return false
  if ((KEY_NAMES as readonly string[]).includes(name)) return true
  const characters = [...name]
  if (characters.length !== 1) return false
  const code = characters[0].codePointAt(0) ?? 0
  return code >= 0x20 && code !== 0x7f
}

/** Part a PART_CLICK action belongs to (`config.partKey`). */
export function actionPartKey(action: WidgetAction): string | undefined {
  const key = record(action.config).partKey
  return typeof key === 'string' && key ? key : undefined
}

/** PART_CLICK chain of one part, in run order. */
export function partClickActions(actions: readonly WidgetAction[] | undefined, partKey: string): WidgetAction[] {
  return actionsForEvent(actions, 'PART_CLICK').filter((action) => actionPartKey(action) === partKey)
}

/** Event options of a chain (read from its first action). */
export function eventOptionsOf(chain: readonly WidgetAction[]): EventOptions {
  const config = record(chain[0]?.config)
  return {
    tagIds: Array.isArray(config.tagIds)
      ? config.tagIds.filter((id): id is string => typeof id === 'string')
      : undefined,
    debounceMs: typeof config.debounceMs === 'number' ? config.debounceMs : undefined,
    intervalMs: typeof config.intervalMs === 'number' ? config.intervalMs : undefined,
    alarmIds: Array.isArray(config.alarmIds)
      ? config.alarmIds.filter((id): id is string => typeof id === 'string')
      : undefined,
    confirm: parseEventConfirm(config.confirm),
  }
}

/** WHILE_PRESSED repeat interval: `intervalMs` within 100..10000 ms (250 when absent or invalid). */
export function repeatIntervalMs(intervalMs: number | undefined): number {
  if (typeof intervalMs !== 'number' || !Number.isFinite(intervalMs)) return DEFAULT_REPEAT_INTERVAL_MS
  return Math.min(MAX_REPEAT_INTERVAL_MS, Math.max(MIN_REPEAT_INTERVAL_MS, Math.round(intervalMs)))
}

/** Tags RUN_SCRIPT actions declare (read and write); the page subscribes to them. */
export function scriptTagIds(actions: readonly WidgetAction[] | undefined): string[] {
  const ids = new Set<string>()
  for (const action of actions ?? []) {
    if (actionTypeOf(action) !== 'RUN_SCRIPT') continue
    const config = record(action.config)
    for (const key of ['readTagIds', 'writeTagIds'])
      for (const id of Array.isArray(config[key]) ? (config[key] as unknown[]) : [])
        if (typeof id === 'string') ids.add(id)
  }
  return [...ids]
}

/** Tags screen handlers need on the page: the tags their scripts read and write. */
export function handlerTagIds(handlers: readonly WidgetAction[] | undefined): string[] {
  return scriptTagIds(handlers)
}
