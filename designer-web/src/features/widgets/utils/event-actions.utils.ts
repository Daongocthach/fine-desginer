/**
 * One event model for widgets, screens and the project: an event runs an
 * ordered chain of actions, and running a script is one of them (RUN_SCRIPT).
 *
 * Copy of designer-server/src/hmi-core/script-actions.ts (same rules); both
 * are tested against the shared fixture `event-actions.fixtures.json`.
 */
import type { DesignerWidget, WidgetAction } from '../types'

/** PART_CLICK: a part of the widget was clicked (MODEL_3D); the action's `config.partKey` names the part. */
export const WIDGET_EVENTS = ['CLICK', 'LOAD', 'VALUE_CHANGE', 'INPUT_CHANGE', 'TIMER', 'PART_CLICK'] as const
export const SCREEN_EVENTS = ['SCREEN_OPEN', 'SCREEN_CLOSE', 'TIMER'] as const
export const PROJECT_EVENTS = ['RUNTIME_START', 'TAG_CHANGE'] as const
export const ACTION_TYPES = [
  'NAVIGATE_SCREEN',
  'OPEN_POPUP',
  'CLOSE_POPUP',
  'WRITE_TAG',
  'RUN_SCRIPT',
  // Runtime account actions of the project's own sign-in screens (runtime only).
  'LOGIN',
  'LOGOUT',
  'REGISTER',
  'MANAGE_ACCOUNTS',
] as const

export type WidgetEvent = (typeof WIDGET_EVENTS)[number]
export type ScreenEvent = (typeof SCREEN_EVENTS)[number]
export type ProjectEvent = (typeof PROJECT_EVENTS)[number]
export type AnyEvent = WidgetEvent | ScreenEvent | ProjectEvent
export type EventActionType = (typeof ACTION_TYPES)[number]

/** Events a widget can have in the designer (TIMER belongs to screens). */
export const DESIGNER_WIDGET_EVENTS = ['CLICK', 'LOAD', 'VALUE_CHANGE', 'INPUT_CHANGE'] as const

export const LEGACY_SCRIPT_KEYS = ['scriptAssetId', 'scriptFunction', 'scriptEvent'] as const
export const MIN_TIMER_INTERVAL_MS = 1000
export const DEFAULT_VALUE_CHANGE_DEBOUNCE_MS = 250

const EVENT_ALIASES: Record<string, string> = { ONCLICK: 'CLICK', ONLOAD: 'LOAD' }
const ACTION_ALIASES: Record<string, EventActionType> = {
  NAVIGATE: 'NAVIGATE_SCREEN',
  NAVIGATESCREEN: 'NAVIGATE_SCREEN',
  OPENPOPUP: 'OPEN_POPUP',
  CLOSEPOPUP: 'CLOSE_POPUP',
  WRITETAG: 'WRITE_TAG',
  RUNSCRIPT: 'RUN_SCRIPT',
  SIGNIN: 'LOGIN',
  SIGNOUT: 'LOGOUT',
  MANAGEACCOUNTS: 'MANAGE_ACCOUNTS',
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
  /** VALUE_CHANGE / TAG_CHANGE: tags to watch; empty = every binding (VALUE_CHANGE). */
  tagIds?: string[]
  debounceMs?: number
  /** TIMER */
  intervalMs?: number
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
  }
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

/** Tags screen/project handlers need on the page: TAG_CHANGE watches and script tags. */
export function handlerTagIds(handlers: readonly WidgetAction[] | undefined): string[] {
  const ids = new Set(scriptTagIds(handlers))
  for (const handler of handlers ?? []) {
    if (normalizeEventName(handler.event) !== 'TAG_CHANGE') continue
    for (const id of eventOptionsOf([handler]).tagIds ?? []) ids.add(id)
  }
  return [...ids]
}
