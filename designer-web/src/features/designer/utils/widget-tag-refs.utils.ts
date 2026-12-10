import type { DesignerTag, DesignerWidget } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { textTemplateTagIds } from '@/features/widgets/utils/text-template'
import { getTextTemplate } from '@/features/widgets/utils/text-template'

/** Window event asking the designer to open the Data tab and locate `detail.tagId`. */
export const REVEAL_TAG_IN_SIDEBAR_EVENT = 'fine-design:reveal-tag-in-sidebar'

export interface RevealTagRequest {
  tagId: string
  tagName?: string
}

export interface WidgetTagRef {
  id: string
  name: string
  shortName: string
}

/** Dispatches a request to open the left sidebar Data tab and locate a tag. */
export function revealTagInSidebar(tagId: string, tagName?: string): void {
  if (typeof window === 'undefined' || !tagId) return
  window.dispatchEvent(new CustomEvent<RevealTagRequest>(REVEAL_TAG_IN_SIDEBAR_EVENT, { detail: { tagId, tagName } }))
}

/**
 * Unique tag IDs attached to `widget` (read/write bindings, text template,
 * write actions, scripts and HTML tag refs), preserving primary order first.
 */
export function widgetAttachedTagIds(
  widget:
    (Pick<DesignerWidget, 'bindings' | 'config' | 'actions'> & { type?: DesignerWidget['type'] }) | null | undefined,
): string[] {
  if (!widget) return []
  const seen = new Set<string>()
  const ordered: string[] = []
  const push = (tagId?: string | null) => {
    const trimmed = typeof tagId === 'string' ? tagId.trim() : ''
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    ordered.push(trimmed)
  }

  for (const binding of widget.bindings ?? []) {
    push(binding.tagId)
  }
  for (const tagId of textTemplateTagIds(getTextTemplate({ type: widget.type ?? 'TEXT', config: widget.config }))) {
    push(tagId)
  }
  for (const action of widget.actions ?? []) {
    const name = (action.action ?? action.type)?.trim().toUpperCase()
    if (name === 'WRITE_TAG' && typeof action.target === 'string') {
      push(action.target)
    }
  }
  for (const tagId of boundTagIds([{ ...widget, type: widget.type ?? 'TEXT' } as DesignerWidget])) {
    push(tagId)
  }
  return ordered
}

/** Short display label of a tag name: keeps the trailing segment after the last `.` when present. */
export function shortTagDisplayName(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot >= 0 && dot < name.length - 1) return name.slice(dot + 1)
  return name
}

/** Resolves a widget's attached tag IDs to display labels using `tags` when available. */
export function resolveWidgetTagRefs(
  widget:
    (Pick<DesignerWidget, 'bindings' | 'config' | 'actions'> & { type?: DesignerWidget['type'] }) | null | undefined,
  tags?: readonly Pick<DesignerTag, 'id' | 'name'>[],
): WidgetTagRef[] {
  const ids = widgetAttachedTagIds(widget)
  if (ids.length === 0) return []
  const byId = new Map<string, string>()
  for (const tag of tags ?? []) {
    byId.set(tag.id, tag.name)
    byId.set(tag.id.toLowerCase(), tag.name)
  }
  return ids.map((id) => {
    const name = byId.get(id) ?? byId.get(id.toLowerCase()) ?? id
    return { id, name, shortName: shortTagDisplayName(name) }
  })
}
