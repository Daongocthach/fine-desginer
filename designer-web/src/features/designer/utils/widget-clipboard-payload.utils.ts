import type { DesignerTag, DesignerWidget, WidgetAction, WidgetBinding, WidgetConfig } from '@/features/widgets/types'

/** Name and address of a tag, kept with the copied widgets so another project can match it. */
export interface ClipboardTagRef {
  name: string
  address?: string
}

/**
 * Copied widgets as stored in localStorage (and as text in the system
 * clipboard), so they can be pasted into another screen, project or tab.
 */
export interface WidgetClipboardPayload {
  fineDesignerClipboard: 1
  sourceScreenId?: string
  sourceProjectId?: string
  widgets: DesignerWidget[]
  /** Tags the widgets refer to, by id in the source project. */
  tags: Record<string, ClipboardTagRef>
}

/** Config keys that hold a tag id (chart series, text template variables, ...). */
const TAG_CONFIG_KEYS = new Set(['tagId', 'xTagId', 'yTagId'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** Ids of every tag referenced by bindings, write actions and config of `widgets`. */
function collectTagIds(widgets: readonly DesignerWidget[]): Set<string> {
  const ids = new Set<string>()
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (isRecord(value))
      for (const [key, item] of Object.entries(value)) {
        if (TAG_CONFIG_KEYS.has(key) && typeof item === 'string' && item) ids.add(item)
        else walk(item)
      }
  }
  for (const widget of widgets) {
    walk(widget.config)
    for (const binding of widget.bindings ?? []) {
      if (binding.tagId) ids.add(binding.tagId)
      walk(binding.config)
      walk(binding.transform)
    }
    for (const action of widget.actions ?? []) {
      if (isWriteTagAction(action) && action.target) ids.add(action.target)
    }
  }
  return ids
}

function isWriteTagAction(action: WidgetAction): boolean {
  return (action.action ?? action.type)?.toUpperCase() === 'WRITE_TAG'
}

export function createClipboardPayload(
  widgets: readonly DesignerWidget[],
  sourceTags: readonly DesignerTag[],
  source: { screenId?: string; projectId?: string },
): WidgetClipboardPayload {
  const byId = new Map(sourceTags.map((tag) => [tag.id, tag]))
  const tags: Record<string, ClipboardTagRef> = {}
  for (const id of collectTagIds(widgets)) {
    const tag = byId.get(id)
    if (tag) tags[id] = { name: tag.name, address: tag.address }
  }
  return {
    fineDesignerClipboard: 1,
    sourceScreenId: source.screenId,
    sourceProjectId: source.projectId,
    widgets: widgets.map((widget) => structuredClone(widget)),
    tags,
  }
}

/** Parses stored or pasted text; anything that is not a widget clipboard yields null. */
export function parseClipboardPayload(text: string | null | undefined): WidgetClipboardPayload | null {
  if (!text || !text.includes('fineDesignerClipboard')) return null
  try {
    const value: unknown = JSON.parse(text)
    if (!isRecord(value) || value.fineDesignerClipboard !== 1 || !Array.isArray(value.widgets)) return null
    const widgets = value.widgets.filter(
      (widget): widget is DesignerWidget =>
        isRecord(widget) && typeof widget.id === 'string' && typeof widget.type === 'string',
    )
    if (widgets.length === 0) return null
    return {
      fineDesignerClipboard: 1,
      sourceScreenId: typeof value.sourceScreenId === 'string' ? value.sourceScreenId : undefined,
      sourceProjectId: typeof value.sourceProjectId === 'string' ? value.sourceProjectId : undefined,
      widgets: widgets.map((widget) => ({ ...widget, config: isRecord(widget.config) ? widget.config : {} })),
      tags: isRecord(value.tags) ? (value.tags as Record<string, ClipboardTagRef>) : {},
    }
  } catch {
    return null
  }
}

export interface TagRemapResult {
  widgets: DesignerWidget[]
  /** Tag references that the target project has no matching tag for (they were removed). */
  unmatched: number
}

function tagKey(tag: ClipboardTagRef): string {
  return `${tag.address ?? ''}\u0000${tag.name}`
}

/**
 * Points the tag references of `widgets` at the tags of the target project.
 * A tag matches by address and name, then by address alone, then by name alone.
 * References without a match are removed (bindings, write targets, config ids)
 * so the paste never saves a tag id from another project.
 */
export function remapClipboardTags(
  widgets: readonly DesignerWidget[],
  sourceTags: Readonly<Record<string, ClipboardTagRef>>,
  targetTags: readonly DesignerTag[],
): TagRemapResult {
  const byFull = new Map<string, string>()
  const byAddress = new Map<string, string>()
  const byName = new Map<string, string>()
  for (const tag of targetTags) {
    byFull.set(tagKey(tag), tag.id)
    if (tag.address && !byAddress.has(tag.address)) byAddress.set(tag.address, tag.id)
    if (!byName.has(tag.name)) byName.set(tag.name, tag.id)
  }
  let unmatched = 0
  const resolve = (sourceId: string): string | undefined => {
    const source = sourceTags[sourceId]
    if (!source) return undefined
    return (
      byFull.get(tagKey(source)) ??
      (source.address ? byAddress.get(source.address) : undefined) ??
      byName.get(source.name)
    )
  }

  const remapValue = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(remapValue)
    if (!isRecord(value)) return value
    const next: WidgetConfig = {}
    for (const [key, item] of Object.entries(value)) {
      if (TAG_CONFIG_KEYS.has(key) && typeof item === 'string' && item) {
        const mapped = resolve(item)
        if (mapped) next[key] = mapped
        else unmatched += 1
      } else next[key] = remapValue(item)
    }
    return next
  }

  const remapped = widgets.map((widget) => {
    const bindings: WidgetBinding[] = []
    for (const binding of widget.bindings ?? []) {
      if (!binding.tagId) {
        bindings.push(binding)
        continue
      }
      const mapped = resolve(binding.tagId)
      if (!mapped) {
        unmatched += 1
        continue
      }
      bindings.push({
        ...binding,
        tagId: mapped,
        config: binding.config ? (remapValue(binding.config) as WidgetConfig) : binding.config,
        transform: binding.transform ? (remapValue(binding.transform) as WidgetConfig) : binding.transform,
      })
    }
    const actions = (widget.actions ?? []).map((action) => {
      if (!isWriteTagAction(action) || !action.target) return action
      const mapped = resolve(action.target)
      if (!mapped) unmatched += 1
      return { ...action, target: mapped ?? null }
    })
    return { ...widget, config: remapValue(widget.config) as WidgetConfig, bindings, actions }
  })
  return { widgets: remapped, unmatched }
}
