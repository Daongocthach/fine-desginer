/**
 * One event model for widgets and screens: an event runs an
 * ordered list of actions, and running a script is one of those actions
 * (`RUN_SCRIPT`). Also converts the legacy per-widget script keys
 * (`scriptAssetId` / `scriptFunction` / `scriptEvent`) into actions.
 *
 * Copied to designer-web/src/features/widgets/utils/event-actions.utils.ts
 * (same rules, same fixture in tests).
 */

export const WIDGET_EVENTS = [
  'CLICK',
  'LOAD',
  'VALUE_CHANGE',
  'INPUT_CHANGE',
  'TIMER',
  // A part of a widget was clicked (MODEL_3D); the action's config.partKey names the part.
  'PART_CLICK',
  // Pointer down on the widget.
  'PRESS',
  // Pointer up / cancel / capture lost; always fires after PRESS.
  'RELEASE',
  // Repeats every config.intervalMs while the widget is held.
  'WHILE_PRESSED',
  // A key was pressed while the widget has focus (keydown inside its frame); config.key names it.
  'KEY',
] as const;
export const SCREEN_EVENTS = [
  'SCREEN_OPEN',
  'SCREEN_CLOSE',
  'TIMER',
  // Live data link lost / back.
  'CONNECTION_LOST',
  'CONNECTION_RESTORED',
  // An alarm became active / returned to normal; optional config.alarmIds filters them.
  'ALARM_RAISED',
  'ALARM_CLEARED',
] as const;
export const ACTION_TYPES = [
  'NAVIGATE_SCREEN',
  'OPEN_POPUP',
  'CLOSE_POPUP',
  'WRITE_TAG',
  'RUN_SCRIPT',
  // Acknowledge alarms (config.alarmIds, or every unacknowledged alarm).
  'ACK_ALARMS',
  // Toast: config.message, config.tone (info | success | warning | error).
  'NOTIFY',
  // Switch the runtime language: config.locale.
  'SET_LANGUAGE',
  // Fly a MODEL_3D widget's camera to a part or back to its home view.
  'FOCUS_3D',
] as const;

export type WidgetEvent = (typeof WIDGET_EVENTS)[number];
export type ScreenEvent = (typeof SCREEN_EVENTS)[number];
export type EventActionType = (typeof ACTION_TYPES)[number];

export const LEGACY_SCRIPT_KEYS = [
  'scriptAssetId',
  'scriptFunction',
  'scriptEvent',
] as const;
export const MIN_TIMER_INTERVAL_MS = 1000;
/** WHILE_PRESSED repeat interval (config.intervalMs). */
export const MIN_REPEAT_INTERVAL_MS = 100;
export const MAX_REPEAT_INTERVAL_MS = 10_000;
export const DEFAULT_REPEAT_INTERVAL_MS = 250;
/** WRITE_TAG modes; the `bit-*` modes need config.bit (0..31). */
export const WRITE_TAG_MODES = [
  'set',
  'toggle',
  'increment',
  'bit-set',
  'bit-clear',
  'bit-toggle',
] as const;
export type WriteTagMode = (typeof WRITE_TAG_MODES)[number];
export const BIT_WRITE_MODES = ['bit-set', 'bit-clear', 'bit-toggle'] as const;
export const MAX_WRITE_BIT = 31;
export const NOTIFY_TONES = ['info', 'success', 'warning', 'error'] as const;
export type NotifyTone = (typeof NOTIFY_TONES)[number];
export const MAX_NOTIFY_MESSAGE_LENGTH = 500;
export const MAX_ALARM_IDS = 100;
export const DEFAULT_VALUE_CHANGE_DEBOUNCE_MS = 250;
/** FOCUS_3D defaults and bounds. */
export const DEFAULT_FOCUS_3D_DURATION_MS = 700;
export const MIN_FOCUS_3D_DURATION_MS = 0;
export const MAX_FOCUS_3D_DURATION_MS = 10_000;
export const DEFAULT_FOCUS_3D_DISTANCE = 1;
export const MIN_FOCUS_3D_DISTANCE = 0.1;
export const MAX_FOCUS_3D_DISTANCE = 10;
export const MAX_FOCUS_3D_PART_KEY_LENGTH = 200;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuidString = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value);

const EVENT_ALIASES: Record<string, string> = {
  ONCLICK: 'CLICK',
  ONLOAD: 'LOAD',
};
const ACTION_ALIASES: Record<string, EventActionType> = {
  NAVIGATE: 'NAVIGATE_SCREEN',
  NAVIGATESCREEN: 'NAVIGATE_SCREEN',
  OPENPOPUP: 'OPEN_POPUP',
  CLOSEPOPUP: 'CLOSE_POPUP',
  WRITETAG: 'WRITE_TAG',
  RUNSCRIPT: 'RUN_SCRIPT',
  ACKALARMS: 'ACK_ALARMS',
  ACKNOWLEDGEALARMS: 'ACK_ALARMS',
  NOTIFY: 'NOTIFY',
  TOAST: 'NOTIFY',
  SETLANGUAGE: 'SET_LANGUAGE',
  SETLOCALE: 'SET_LANGUAGE',
  FOCUS3D: 'FOCUS_3D',
};

/** `click`, `onClick`, `value-change` → `CLICK`, `CLICK`, `VALUE_CHANGE`; unknown names keep their upper-case form. */
export function normalizeEventName(value: unknown): string {
  const upper = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return EVENT_ALIASES[upper] ?? upper;
}

/** `navigate`, `writeTag`, `write_tag` → `NAVIGATE_SCREEN`, `WRITE_TAG`, `WRITE_TAG`. */
export function normalizeActionType(value: unknown): string {
  const upper = String(value ?? '')
    .trim()
    .toUpperCase();
  return (
    ACTION_ALIASES[upper.replace(/[_\s-]+/g, '')] ??
    upper.replace(/[\s-]+/g, '_')
  );
}

export interface ActionLike {
  id?: string;
  event?: string;
  action?: string;
  type?: string;
  target?: string | null;
  config?: unknown;
  sortOrder?: number;
}

export interface RunScriptConfig {
  assetId: string;
  function: string;
  args?: Record<string, unknown>;
  /** Tags the script reads with `ctx.readTag` (subscribed by the page). */
  readTagIds?: string[];
  /** Tags the script may write with `ctx.writeTag`; any other write is refused. */
  writeTagIds?: string[];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function actionName(action: ActionLike): string {
  return normalizeActionType(action.action ?? action.type);
}

/** `{ assetId, function }` of a RUN_SCRIPT action; undefined for other actions. */
export function runScriptTarget(
  action: ActionLike,
): { assetId: string; function: string } | undefined {
  if (actionName(action) !== 'RUN_SCRIPT') return undefined;
  const config = record(action.config);
  return typeof config.assetId === 'string' && config.assetId
    ? {
        assetId: config.assetId,
        function: typeof config.function === 'string' ? config.function : '',
      }
    : undefined;
}

/** Widget HTML that can emit input events: inline HTML or a linked legacy HTML asset. */
export function widgetHasHtml(
  config: Record<string, unknown>,
  type?: string,
): boolean {
  return (
    (typeof config.htmlSource === 'string' &&
      config.htmlSource.trim() !== '') ||
    (typeof config.htmlAssetId === 'string' && config.htmlAssetId !== '') ||
    type?.toUpperCase() === 'HTML'
  );
}

/** Events the legacy `scriptEvent` ran on (see the old sandbox: onChange also fired for HTML inputs). */
export function legacyScriptEvents(
  scriptEvent: unknown,
  hasHtml: boolean,
): WidgetEvent[] {
  if (scriptEvent === 'onLoad') return ['LOAD'];
  if (scriptEvent === 'onChange')
    return hasHtml ? ['VALUE_CHANGE', 'INPUT_CHANGE'] : ['VALUE_CHANGE'];
  return ['CLICK'];
}

export function hasLegacyScriptKeys(config: unknown): boolean {
  const object = record(config);
  return LEGACY_SCRIPT_KEYS.some((key) => key in object);
}

export interface LegacyScriptMigration<T extends ActionLike> {
  /** Config without the legacy script keys. */
  config: Record<string, unknown>;
  /** Actions to append (empty when equivalent RUN_SCRIPT actions already exist). */
  added: T[];
  /** True when the config had legacy keys. */
  changed: boolean;
}

/**
 * Converts the legacy script keys of a widget into RUN_SCRIPT actions:
 * onClick → CLICK, onLoad → LOAD, onChange → VALUE_CHANGE (+ INPUT_CHANGE when
 * the widget has HTML). Idempotent: an equivalent RUN_SCRIPT action (same
 * event, asset and function) is never added twice. A widget without a script
 * or without a function name ran nothing before and gets no action.
 */
export function migrateLegacyScript<T extends ActionLike = ActionLike>(
  widget: { type?: string; config?: unknown; actions?: readonly ActionLike[] },
  newId?: () => string,
): LegacyScriptMigration<T> {
  const source = record(widget.config);
  if (!hasLegacyScriptKeys(source))
    return { config: source, added: [], changed: false };
  const config: Record<string, unknown> = { ...source };
  for (const key of LEGACY_SCRIPT_KEYS) delete config[key];
  const assetId =
    typeof source.scriptAssetId === 'string' ? source.scriptAssetId.trim() : '';
  const fn =
    typeof source.scriptFunction === 'string'
      ? source.scriptFunction.trim()
      : '';
  if (!assetId || !fn) return { config, added: [], changed: true };
  const actions = [...(widget.actions ?? [])];
  const added: T[] = [];
  for (const event of legacyScriptEvents(
    source.scriptEvent,
    widgetHasHtml(source, widget.type),
  )) {
    const sameEvent = [...actions, ...added].filter(
      (action) => normalizeEventName(action.event) === event,
    );
    const exists = sameEvent.some((action) => {
      const target = runScriptTarget(action);
      return target?.assetId === assetId && target.function === fn;
    });
    if (exists) continue;
    const sortOrder =
      sameEvent.reduce(
        (max, action) =>
          Math.max(
            max,
            typeof action.sortOrder === 'number' ? action.sortOrder : 0,
          ),
        -1,
      ) + 1;
    added.push({
      ...(newId ? { id: newId() } : {}),
      event,
      action: 'RUN_SCRIPT',
      target: null,
      config: { assetId, function: fn },
      sortOrder,
    } as T);
  }
  return { config, added, changed: true };
}

function uuidList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isUuidString) : [];
}

/** Tags read and written by actions that the document model cannot represent (kept in `meta.legacyActions`). */
export function actionTagReferences(actions: readonly unknown[]): {
  tagIds: string[];
  writableTagIds: string[];
} {
  const read = new Set<string>();
  const write = new Set<string>();
  for (const item of actions) {
    const action = record(item) as ActionLike;
    const name = actionName(action);
    if (name === 'WRITE_TAG' && isUuidString(action.target)) {
      read.add(action.target);
      write.add(action.target);
    }
    if (name === 'RUN_SCRIPT') {
      const config = record(action.config);
      uuidList(config.readTagIds).forEach((id) => read.add(id));
      for (const id of uuidList(config.writeTagIds)) {
        read.add(id);
        write.add(id);
      }
    }
  }
  return { tagIds: [...read], writableTagIds: [...write] };
}

/** Actions sorted by `sortOrder`, then by their position (stable). */
export function sortActions<T extends { sortOrder?: number }>(
  actions: readonly T[],
): T[] {
  return actions
    .map((action, index) => ({ action, index }))
    .sort(
      (a, b) =>
        (a.action.sortOrder ?? 0) - (b.action.sortOrder ?? 0) ||
        a.index - b.index,
    )
    .map((item) => item.action);
}
