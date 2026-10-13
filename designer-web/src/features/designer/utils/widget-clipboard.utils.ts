import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import { withDescendantIds } from '../stores/designer.reducer'

function topZIndex(widgets: readonly DesignerWidget[]): number {
  return Math.max(0, ...widgets.map((widget) => widget.zIndex))
}

const NUMBER_SUFFIX = /^(.*?)\s+(\d+)$/

function splitNumberSuffix(name: string): { base: string; number: number | null } {
  const match = NUMBER_SUFFIX.exec(name.trim())
  return match ? { base: match[1], number: Number(match[2]) } : { base: name.trim(), number: null }
}

/**
 * Names copies "<base> N" with the next free number: "Button" → "Button 1",
 * a copy of "Button 1" → "Button 2" (never "Button 1 1").
 */
function createCopyNamer(existingNames: readonly string[]): (name: string) => string {
  const highest = new Map<string, number>()
  const track = (name: string) => {
    const { base, number } = splitNumberSuffix(name)
    if (number !== null) highest.set(base, Math.max(highest.get(base) ?? 0, number))
  }
  existingNames.forEach(track)
  return (name) => {
    const { base } = splitNumberSuffix(name)
    const next = `${base} ${(highest.get(base) ?? 0) + 1}`
    track(next)
    return next
  }
}

/** "Screen" → "Screen 1"; the number is the next free one among `existingNames`. */
export function nextCopyName(name: string, existingNames: readonly string[]): string {
  return createCopyNamer(existingNames)(name)
}

/** "TEXT_INPUT" → "Text input": the base name of a copy of a widget that has no name. */
function typeBaseName(type: string): string {
  const words = type.replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export interface PasteOptions {
  /**
   * Keep the parent of copies whose parent was not copied with them (duplicate
   * in place). By default such copies are placed at the top level (paste).
   */
  keepExternalParents?: boolean
}

/** The selected widgets plus everything nested inside them, in document order. */
export function collectWithDescendants(
  widgets: readonly DesignerWidget[],
  selectedIds: readonly string[],
): DesignerWidget[] {
  const ids = withDescendantIds(widgets, selectedIds)
  return widgets.filter((widget) => ids.has(widget.id))
}

/**
 * Widgets to add for a paste of `clipboard`, shifted by `offset` and stacked on
 * top. Every copy gets a new id; parents copied together are remapped. Bindings
 * and actions are copied without their server ids.
 */
export function pasteWidgetInputs(
  clipboard: readonly DesignerWidget[],
  widgets: readonly DesignerWidget[],
  offset: number,
  screenId: string,
  options: PasteOptions = {},
): WidgetCreateInput[] {
  const copyName = createCopyNamer(widgets.flatMap((widget) => (widget.name ? [widget.name] : [])))
  const maxZ = topZIndex(widgets)
  const knownIds = new Set(widgets.map((widget) => widget.id))
  const idMap = new Map(clipboard.map((widget) => [widget.id, createWidgetId()]))
  const copiedIds = new Set(clipboard.map((widget) => widget.id))
  // Copies keep their stacking order relative to each other.
  const ordered = [...clipboard].sort((left, right) => left.zIndex - right.zIndex)
  const zOf = new Map(ordered.map((widget, index) => [widget.id, maxZ + index + 1]))
  // A pasted copy of a linked component is a new copy of it.
  const instanceIds = new Map<string, string>()
  return clipboard.map((widget) => {
    const parentCopied = widget.parentWidgetId ? copiedIds.has(widget.parentWidgetId) : false
    const parentWidgetId = widget.parentWidgetId
      ? parentCopied
        ? (idMap.get(widget.parentWidgetId) ?? null)
        : options.keepExternalParents && knownIds.has(widget.parentWidgetId)
          ? widget.parentWidgetId
          : null
      : null
    return {
      id: idMap.get(widget.id),
      screenId,
      type: widget.type,
      // Only the copied roots get a number suffix; their children keep their names.
      name: parentCopied ? widget.name : copyName(widget.name || typeBaseName(widget.type)),
      parentWidgetId,
      x: Math.max(0, widget.x + offset),
      y: Math.max(0, widget.y + offset),
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation,
      zIndex: zOf.get(widget.id) ?? maxZ + 1,
      visible: widget.visible,
      locked: false,
      config: withNewInstanceId(structuredClone(widget.config), instanceIds),
      bindings: (widget.bindings ?? []).map((binding) => ({
        ...structuredClone(binding),
        id: undefined,
        widgetId: undefined,
        tag: undefined,
      })),
      actions: (widget.actions ?? []).map((action) => ({
        ...structuredClone(action),
        id: undefined,
        widgetId: undefined,
        // A popup copied together with its opener is opened by the copy.
        target: action.target ? (idMap.get(action.target) ?? action.target) : action.target,
      })),
    }
  })
}

/**
 * Copies of the selected widgets (with their children, bindings and actions)
 * one grid step down and right, stacked on top, in the same parent.
 */
export function duplicateWidgetInputs(
  widgets: readonly DesignerWidget[],
  selectedIds: readonly string[],
  offset: number,
  screenId: string,
  options: Omit<PasteOptions, 'keepExternalParents'> = {},
): WidgetCreateInput[] {
  return pasteWidgetInputs(collectWithDescendants(widgets, selectedIds), widgets, offset, screenId, {
    ...options,
    keepExternalParents: true,
  })
}

/** Config with its linked-component copy id (`symbolInstance.id`) replaced by the paste's own. */
function withNewInstanceId(
  config: DesignerWidget['config'],
  instanceIds: Map<string, string>,
): DesignerWidget['config'] {
  const link = config.symbolInstance
  if (!link || typeof link !== 'object' || Array.isArray(link)) return config
  const id = (link as { id?: unknown }).id
  if (typeof id !== 'string') return config
  if (!instanceIds.has(id)) instanceIds.set(id, createWidgetId())
  return { ...config, symbolInstance: { ...(link as Record<string, unknown>), id: instanceIds.get(id) } }
}
