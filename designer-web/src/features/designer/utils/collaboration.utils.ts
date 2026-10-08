import type { DesignerWidget } from '@/features/widgets/types'
import type { DesignChanges, WidgetFieldPatch } from '../types/collaboration.types'
import type { DesignerScreen, DesignerSnapshot } from '../types'

/** Screen fields that are not part of the shared document. */
const LOCAL_SCREEN_FIELDS = new Set(['id', 'projectId', 'designVersion'])
/** Widget fields that are not shared (server bookkeeping or legacy aliases). */
const LOCAL_WIDGET_FIELDS = new Set(['id', 'config', 'createdAt', 'updatedAt', 'props'])

/** Pending-key of a widget field, a widget config key or a screen field. */
export const fieldKey = (id: string, field: string) => `w:${id}:${field}`
export const configKey = (id: string, key: string) => `c:${id}:${key}`
export const screenKey = (field: string) => `s:${field}`
const widgetKey = (id: string) => `w:${id}`

function patchOf(before: DesignerWidget, after: DesignerWidget): WidgetFieldPatch | null {
  const patch: WidgetFieldPatch = { id: after.id }
  const fields: Record<string, unknown> = {}
  const unset: string[] = []
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys) {
    if (LOCAL_WIDGET_FIELDS.has(key)) continue
    const previous = before[key as keyof DesignerWidget]
    const next = after[key as keyof DesignerWidget]
    if (Object.is(previous, next)) continue
    if (next === undefined) unset.push(key)
    else fields[key] = next
  }
  if (before.config !== after.config) {
    const config: Record<string, unknown> = {}
    const removed: string[] = []
    for (const key of new Set([...Object.keys(before.config), ...Object.keys(after.config)])) {
      if (Object.is(before.config[key], after.config[key])) continue
      if (!(key in after.config) || after.config[key] === undefined) removed.push(key)
      else config[key] = after.config[key]
    }
    if (Object.keys(config).length) patch.config = config
    if (removed.length) patch.configRemoved = removed
  }
  if (Object.keys(fields).length) patch.fields = fields
  if (unset.length) patch.unset = unset
  return patch.fields || patch.unset || patch.config || patch.configRemoved ? patch : null
}

function screenPatchOf(before: DesignerScreen | null, after: DesignerScreen | null): Record<string, unknown> | null {
  if (before === after || !after) return null
  const patch: Record<string, unknown> = {}
  const previous = (before ?? {}) as unknown as Record<string, unknown>
  const next = after as unknown as Record<string, unknown>
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    if (LOCAL_SCREEN_FIELDS.has(key) || Object.is(previous[key], next[key])) continue
    // JSON drops undefined; null clears the field on the receiving side.
    patch[key] = next[key] ?? null
  }
  return Object.keys(patch).length ? patch : null
}

/**
 * What changed from `before` to `after`, field by field. Widgets keep their
 * object identity when untouched (see the designer reducer), so unchanged
 * widgets are skipped by reference.
 */
export function diffDocument(before: DesignerSnapshot, after: DesignerSnapshot): DesignChanges | null {
  const changes: DesignChanges = {}
  if (before.widgets !== after.widgets) {
    const previousById = new Map(before.widgets.map((widget) => [widget.id, widget]))
    const add: DesignerWidget[] = []
    const patches: WidgetFieldPatch[] = []
    for (const widget of after.widgets) {
      const previous = previousById.get(widget.id)
      previousById.delete(widget.id)
      if (!previous) add.push(widget)
      else if (previous !== widget) {
        const patch = patchOf(previous, widget)
        if (patch) patches.push(patch)
      }
    }
    if (add.length) changes.add = add
    if (patches.length) changes.patches = patches
    if (previousById.size) changes.remove = [...previousById.keys()]
  }
  const screen = screenPatchOf(before.screen, after.screen)
  if (screen) changes.screen = screen
  return changes.add || changes.patches || changes.remove || changes.screen ? changes : null
}

/** Keys of everything `changes` sets, for holding local values until the server acknowledges them. */
export function changedKeys(changes: DesignChanges): string[] {
  const keys: string[] = []
  for (const widget of changes.add ?? []) keys.push(widgetKey(widget.id))
  for (const id of changes.remove ?? []) keys.push(widgetKey(id))
  for (const patch of changes.patches ?? []) {
    for (const field of Object.keys(patch.fields ?? {})) keys.push(fieldKey(patch.id, field))
    for (const field of patch.unset ?? []) keys.push(fieldKey(patch.id, field))
    for (const key of Object.keys(patch.config ?? {})) keys.push(configKey(patch.id, key))
    for (const key of patch.configRemoved ?? []) keys.push(configKey(patch.id, key))
  }
  for (const field of Object.keys(changes.screen ?? {})) keys.push(screenKey(field))
  return keys
}

/**
 * Drops the parts of remote `changes` that touch values this editor changed
 * and the server has not acknowledged yet: the server relays those local
 * changes after the remote ones, so every peer ends with the local value.
 */
export function withoutPending(
  changes: DesignChanges,
  pending: Pick<ReadonlySet<string>, 'has' | 'size'>,
): DesignChanges | null {
  if (!pending.size) return changes
  const keep = <T>(items: T[] | undefined, test: (item: T) => boolean) => {
    const kept = items?.filter(test)
    return kept?.length ? kept : undefined
  }
  const pick = (record: Record<string, unknown> | undefined, key: (field: string) => string) => {
    if (!record) return undefined
    const entries = Object.entries(record).filter(([field]) => !pending.has(key(field)))
    return entries.length ? Object.fromEntries(entries) : undefined
  }
  const patches = keep(
    changes.patches?.map((patch): WidgetFieldPatch => {
      if (pending.has(widgetKey(patch.id))) return { id: patch.id }
      return {
        id: patch.id,
        fields: pick(patch.fields, (field) => fieldKey(patch.id, field)),
        unset: keep(patch.unset, (field) => !pending.has(fieldKey(patch.id, field))),
        config: pick(patch.config, (key) => configKey(patch.id, key)),
        configRemoved: keep(patch.configRemoved, (key) => !pending.has(configKey(patch.id, key))),
      }
    }),
    (patch) => Boolean(patch.fields || patch.unset || patch.config || patch.configRemoved),
  )
  const result: DesignChanges = {
    add: keep(changes.add, (widget) => !pending.has(widgetKey(widget.id))),
    patches,
    remove: changes.remove,
    screen: pick(changes.screen, screenKey),
  }
  return result.add || result.patches || result.remove || result.screen ? result : null
}

function applyPatch(widget: DesignerWidget, patch: WidgetFieldPatch): DesignerWidget {
  const next = { ...widget, ...patch.fields } as DesignerWidget & Record<string, unknown>
  for (const field of patch.unset ?? []) delete next[field]
  if (patch.config || patch.configRemoved) {
    const config = { ...widget.config, ...patch.config }
    for (const key of patch.configRemoved ?? []) delete config[key]
    next.config = config
  }
  return next
}

/**
 * Applies remote changes to one snapshot. Untouched widgets keep their
 * identity; `remove` also removes widgets nested in removed ones.
 */
export function applyDesignChanges(snapshot: DesignerSnapshot, changes: DesignChanges): DesignerSnapshot {
  let widgets = snapshot.widgets
  if (changes.patches?.length) {
    const byId = new Map(changes.patches.map((patch) => [patch.id, patch]))
    let touched = false
    const patched = widgets.map((widget) => {
      const patch = byId.get(widget.id)
      if (!patch) return widget
      touched = true
      return applyPatch(widget, patch)
    })
    if (touched) widgets = patched
  }
  if (changes.remove?.length) {
    const ids = new Set(changes.remove)
    let grew = true
    while (grew) {
      grew = false
      for (const widget of widgets)
        if (widget.parentWidgetId && ids.has(widget.parentWidgetId) && !ids.has(widget.id)) {
          ids.add(widget.id)
          grew = true
        }
    }
    if (widgets.some((widget) => ids.has(widget.id))) widgets = widgets.filter((widget) => !ids.has(widget.id))
  }
  if (changes.add?.length) {
    const known = new Set(widgets.map((widget) => widget.id))
    const added = changes.add.filter((widget) => !known.has(widget.id))
    if (added.length) widgets = [...widgets, ...added]
  }
  let screen = snapshot.screen
  if (changes.screen && screen) {
    const next = { ...screen } as DesignerScreen & Record<string, unknown>
    for (const [field, value] of Object.entries(changes.screen)) {
      if (LOCAL_SCREEN_FIELDS.has(field)) continue
      if (value === null && field !== 'background' && field !== 'description') delete next[field]
      else next[field] = value
    }
    screen = next
  }
  return widgets === snapshot.widgets && screen === snapshot.screen ? snapshot : { screen, widgets }
}

/** Stable hue (0-359) for a peer, so each collaborator keeps one color. */
export function peerHue(peerId: string): number {
  let hash = 0
  for (let index = 0; index < peerId.length; index += 1) hash = (hash * 31 + peerId.charCodeAt(index)) | 0
  return Math.abs(hash) % 360
}

export function peerColor(peerId: string): string {
  return `hsl(${peerHue(peerId)} 85% 45%)`
}
