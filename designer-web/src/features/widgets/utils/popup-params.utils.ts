import type { DesignerWidget, WidgetAction } from '../types'

/**
 * Parameterized popups (faceplates). An OPEN_POPUP action may carry
 * `config.tagMap`: tag id used inside the popup → tag id to show instead.
 * One popup designed for `P101_*` then opens for `P102_*`, `P103_*`… from
 * each device's button. The popup content is remapped while it is open;
 * the design keeps its own tags.
 *
 * Same rules as designer-server/src/hmi-core/popup-params.ts.
 */
export type PopupTagMap = Record<string, string>

export const MAX_POPUP_TAG_MAP = 200
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Valid tag map of an action config (uuid → uuid, identity pairs dropped), or undefined. */
export function popupTagMapOf(config: unknown): PopupTagMap | undefined {
  if (!config || typeof config !== 'object') return undefined
  const raw = (config as { tagMap?: unknown }).tagMap
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const map: PopupTagMap = {}
  let count = 0
  for (const [from, to] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_POPUP_TAG_MAP) break
    if (typeof to !== 'string' || !UUID_RE.test(from) || !UUID_RE.test(to) || from === to) continue
    map[from.toLowerCase()] = to.toLowerCase()
    count++
  }
  return count ? map : undefined
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Copy of `value` with every occurrence of a mapped tag id replaced (bindings,
 * write targets, script tag lists, text templates, nested tag maps…). Ids are
 * UUIDs, so a textual replacement cannot hit anything else.
 */
export function remapTagIds<T>(value: T, map: PopupTagMap | undefined): T {
  if (!map) return value
  const keys = Object.keys(map)
  if (!keys.length) return value
  const json = JSON.stringify(value)
  if (json === undefined) return value
  const pattern = new RegExp(keys.map(escapeRegExp).join('|'), 'gi')
  let changed = false
  const next = json.replace(pattern, (match) => {
    changed = true
    return map[match.toLowerCase()] ?? match
  })
  return changed ? (JSON.parse(next) as T) : value
}

/** Ids of the widgets inside `rootId` (not the root itself). */
export function descendantIds(widgets: readonly Pick<DesignerWidget, 'id' | 'parentWidgetId'>[], rootId: string) {
  const children = new Map<string, string[]>()
  for (const widget of widgets) {
    if (!widget.parentWidgetId) continue
    children.set(widget.parentWidgetId, [...(children.get(widget.parentWidgetId) ?? []), widget.id])
  }
  const result = new Set<string>()
  const queue = [...(children.get(rootId) ?? [])]
  while (queue.length) {
    const id = queue.shift()!
    if (result.has(id)) continue
    result.add(id)
    queue.push(...(children.get(id) ?? []))
  }
  return result
}

/**
 * Widgets of a screen with the content of each open parameterized popup
 * remapped to its tag map. Unchanged (same array) when no open popup has one.
 */
export function applyPopupTagMaps(
  widgets: DesignerWidget[],
  tagMaps: Readonly<Record<string, PopupTagMap | undefined>>,
): DesignerWidget[] {
  const entries = Object.entries(tagMaps).filter((entry): entry is [string, PopupTagMap] => Boolean(entry[1]))
  if (!entries.length) return widgets
  const mapOf = new Map<string, PopupTagMap>()
  for (const [popupId, map] of entries) for (const id of descendantIds(widgets, popupId)) mapOf.set(id, map)
  if (!mapOf.size) return widgets
  return widgets.map((widget) => {
    const map = mapOf.get(widget.id)
    return map ? remapTagIds(widget, map) : widget
  })
}

/** `{ target, tagMap }` of each OPEN_POPUP action that carries a tag map. */
export function popupTagMapRequests(actions: readonly WidgetAction[] | undefined) {
  const result: Array<{ target: string; tagMap: PopupTagMap }> = []
  for (const action of actions ?? []) {
    if ((action.action ?? action.type)?.trim().toUpperCase() !== 'OPEN_POPUP' || !action.target) continue
    const tagMap = popupTagMapOf(action.config)
    if (tagMap) result.push({ target: action.target, tagMap })
  }
  return result
}

const UUID_IN_TEXT_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi

/**
 * Tags the content of popup `popupId` uses (bindings, write targets, text
 * templates, script tag lists…), in first-use order: the ids among `tagIds`
 * that appear in its widgets. These are the parameters an opener can pass.
 */
export function popupContentTagIds(
  widgets: readonly DesignerWidget[],
  popupId: string,
  tagIds: ReadonlySet<string>,
): string[] {
  const inside = descendantIds(widgets, popupId)
  const result: string[] = []
  const seen = new Set<string>()
  for (const widget of widgets) {
    if (!inside.has(widget.id)) continue
    // Ids of the widget itself and its parent are not tags.
    const content = JSON.stringify([widget.config, widget.bindings, widget.actions])
    for (const match of content.matchAll(UUID_IN_TEXT_RE)) {
      const id = match[0].toLowerCase()
      if (!seen.has(id) && tagIds.has(id)) {
        seen.add(id)
        result.push(id)
      }
    }
  }
  return result
}
