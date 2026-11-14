/**
 * Parameterized popups (faceplates). An OPEN_POPUP action may carry
 * `config.tagMap`: tag id used inside the popup → tag id to show instead,
 * so one popup designed for `P101_*` opens for `P102_*`, `P103_*`… The
 * runtime remaps the popup content while it is open; the server treats the
 * remapped content as extra (virtual) widgets when it decides which tags a
 * release reads and writes and which limits apply.
 *
 * Copied to designer-web/src/features/widgets/utils/popup-params.utils.ts
 * (same rules).
 */
import type { LegacyAction, LegacyWidget } from './legacy-converter';

export type PopupTagMap = Record<string, string>;

export const MAX_POPUP_TAG_MAP = 200;
/** Popups opened from parameterized popups are expanded this deep. */
export const MAX_POPUP_PARAM_DEPTH = 3;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Valid tag map of an action config (uuid → uuid, identity pairs dropped), or undefined. */
export function popupTagMapOf(config: unknown): PopupTagMap | undefined {
  if (!config || typeof config !== 'object') return undefined;
  const raw = (config as { tagMap?: unknown }).tagMap;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const map: PopupTagMap = {};
  let count = 0;
  for (const [from, to] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_POPUP_TAG_MAP) break;
    if (
      typeof to !== 'string' ||
      !UUID_RE.test(from) ||
      !UUID_RE.test(to) ||
      from === to
    )
      continue;
    map[from.toLowerCase()] = to.toLowerCase();
    count++;
  }
  return count ? map : undefined;
}

/**
 * Checks the shape of `config.tagMap` of an OPEN_POPUP action; returns the
 * error message, or null when it is absent or valid.
 */
export function popupTagMapProblem(config: unknown): string | null {
  if (!config || typeof config !== 'object') return null;
  const raw = (config as { tagMap?: unknown }).tagMap;
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw))
    return 'config.tagMap must be an object of tag ids';
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_POPUP_TAG_MAP)
    return `config.tagMap may map at most ${MAX_POPUP_TAG_MAP} tags`;
  for (const [from, to] of entries)
    if (!UUID_RE.test(from) || typeof to !== 'string' || !UUID_RE.test(to))
      return 'config.tagMap must map tag ids to tag ids';
  return null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Copy of `value` with every occurrence of a mapped tag id replaced. */
export function remapTagIds<T>(value: T, map: PopupTagMap | undefined): T {
  if (!map) return value;
  const keys = Object.keys(map);
  if (!keys.length) return value;
  const json = JSON.stringify(value);
  if (json === undefined) return value;
  const pattern = new RegExp(keys.map(escapeRegExp).join('|'), 'gi');
  let changed = false;
  const next = json.replace(pattern, (match) => {
    changed = true;
    return map[match.toLowerCase()] ?? match;
  });
  return changed ? (JSON.parse(next) as T) : value;
}

/**
 * Remapped copies of the content of every popup screen that an action of
 * `rows` opens with a tag map (and, a few levels deep, of popups opened from
 * those). The copies keep their widget ids; they only exist to collect the
 * tags and write limits of what the runtime shows.
 */
export function popupInstanceRows(
  rows: readonly LegacyWidget[],
  widgetsByScreen: Readonly<
    Record<string, readonly LegacyWidget[] | undefined>
  >,
  screens: ReadonlyArray<{ id: string; type: string }>,
  additionalActions: readonly LegacyAction[] = [],
): LegacyWidget[] {
  const popupIds = new Set(
    screens
      .filter((screen) => screen.type === 'POPUP')
      .map((screen) => screen.id),
  );
  const result: LegacyWidget[] = [];
  const done = new Set<string>();
  let sources: readonly LegacyWidget[] = additionalActions.length
    ? [
        ...rows,
        {
          id: 'event-handlers',
          type: 'BUTTON',
          actions: [...additionalActions],
        },
      ]
    : rows;
  for (
    let depth = 0;
    depth < MAX_POPUP_PARAM_DEPTH && sources.length;
    depth++
  ) {
    const next: LegacyWidget[] = [];
    for (const source of sources) {
      for (const action of source.actions ?? []) {
        if (
          (action.action ?? action.type ?? '').trim().toUpperCase() !==
            'OPEN_POPUP' ||
          !action.target
        )
          continue;
        const map = popupTagMapOf(action.config);
        if (!popupIds.has(action.target) || !map) continue;
        const key = `${action.target}:${JSON.stringify(map)}`;
        if (done.has(key)) continue;
        done.add(key);
        const copies = (widgetsByScreen[action.target] ?? []).map((row) =>
          remapTagIds(row, map),
        );
        result.push(...copies);
        next.push(...copies);
      }
    }
    sources = next;
  }
  return result;
}

