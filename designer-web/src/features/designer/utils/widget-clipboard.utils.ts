import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { createWidgetId, isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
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

/** "PROGRESS_BAR" → "Progress bar": the base name of a copy of a widget that has no name. */
function typeBaseName(type: string): string {
  const words = type.replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export interface PastePlacement {
  /** Shift applied to every copy. */
  delta: { x: number; y: number }
  /** Panel/group the copied roots go into, or null for the screen. */
  parentWidgetId: string | null
}

export interface PasteOptions {
  /**
   * Keep the parent of copies whose parent was not copied with them (duplicate
   * in place). By default such copies are placed at the top level (paste).
   */
  keepExternalParents?: boolean
  /** Paste at a point (see `pastePlacement`) instead of offsetting by the grid step. */
  placement?: PastePlacement
}

/** The selected widgets plus everything nested inside them, in document order. */
export function collectWithDescendants(
  widgets: readonly DesignerWidget[],
  selectedIds: readonly string[],
): DesignerWidget[] {
  const ids = withDescendantIds(widgets, selectedIds)
  return widgets.filter((widget) => ids.has(widget.id))
}

/** Panels/cards, groups and repeaters: widgets drawn on top of them belong to them. */
function isCopyContainer(widget: DesignerWidget): boolean {
  const type = widget.type.toUpperCase()
  return type === 'PANEL' || type === 'GROUP' || type === 'REPEATER'
}

const EDGE_TOLERANCE = 0.5

function liesInside(widget: DesignerWidget, container: DesignerWidget): boolean {
  return (
    widget.x >= container.x - EDGE_TOLERANCE &&
    widget.y >= container.y - EDGE_TOLERANCE &&
    widget.x + widget.width <= container.x + container.width + EDGE_TOLERANCE &&
    widget.y + widget.height <= container.y + container.height + EDGE_TOLERANCE
  )
}

/**
 * Widgets to copy for the selection: the selected widgets, their children and
 * the widgets that only *look* nested in a selected card/group — placed fully
 * inside it, above it, but never attached to it (pasted or moved there as part
 * of a multi-selection). The returned copies of those loose widgets are
 * attached to their card (`parentWidgetId`), so a paste or duplicate keeps them
 * inside the copied card instead of leaving them behind.
 */
export function collectCopySet(widgets: readonly DesignerWidget[], selectedIds: readonly string[]): DesignerWidget[] {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const ids = withDescendantIds(widgets, selectedIds)
  const attachTo = new Map<string, string>()
  const isAncestor = (candidate: DesignerWidget, of: DesignerWidget) => {
    const seen = new Set<string>()
    let parentId = of.parentWidgetId
    while (parentId && !seen.has(parentId)) {
      if (parentId === candidate.id) return true
      seen.add(parentId)
      parentId = byId.get(parentId)?.parentWidgetId ?? null
    }
    return false
  }
  let changed = true
  while (changed) {
    changed = false
    const containers = widgets.filter((widget) => ids.has(widget.id) && isCopyContainer(widget))
    if (containers.length === 0) break
    for (const widget of widgets) {
      if (ids.has(widget.id) || isPopupWidget(widget)) continue
      // Only loose widgets: top level or a sibling of the card, never a child of something else.
      const owner = containers
        .filter(
          (container) =>
            (!widget.parentWidgetId || widget.parentWidgetId === container.parentWidgetId) &&
            widget.zIndex > container.zIndex &&
            liesInside(widget, container) &&
            !isAncestor(widget, container),
        )
        // The innermost (top-most) card wins when cards are nested.
        .sort((left, right) => right.zIndex - left.zIndex)[0]
      if (!owner) continue
      attachTo.set(widget.id, owner.id)
      for (const id of withDescendantIds(widgets, [widget.id])) ids.add(id)
      changed = true
    }
  }
  return widgets
    .filter((widget) => ids.has(widget.id))
    .map((widget) => {
      const parentWidgetId = attachTo.get(widget.id)
      return parentWidgetId ? { ...widget, parentWidgetId } : widget
    })
}

/** Keeps a span of `size` inside `[start, start + length]`, or at `start` when it does not fit. */
function clampSpan(value: number, start: number, length: number, size: number): number {
  return Math.max(start, Math.min(value, start + length - size))
}

/**
 * Where a paste at canvas `point` lands: the bounding box of the copied roots is
 * centred on the point (snapped with `snap`) and kept inside the panel/group under
 * the point, the topmost one, or else on the screen. The roots then go into that
 * panel/group.
 */
export function pastePlacement(
  clipboard: readonly DesignerWidget[],
  widgets: readonly DesignerWidget[],
  point: { x: number; y: number },
  screen: { width: number; height: number },
  snap: (value: number) => number,
): PastePlacement {
  const copiedIds = new Set(clipboard.map((widget) => widget.id))
  const roots = clipboard.filter((widget) => !widget.parentWidgetId || !copiedIds.has(widget.parentWidgetId))
  const left = Math.min(...roots.map((widget) => widget.x))
  const top = Math.min(...roots.map((widget) => widget.y))
  const width = Math.max(...roots.map((widget) => widget.x + widget.width)) - left
  const height = Math.max(...roots.map((widget) => widget.y + widget.height)) - top

  const frame = widgets
    .filter(
      (widget) =>
        isCopyContainer(widget) &&
        widget.visible !== false &&
        point.x >= widget.x &&
        point.x <= widget.x + widget.width &&
        point.y >= widget.y &&
        point.y <= widget.y + widget.height,
    )
    .sort((a, b) => b.zIndex - a.zIndex)[0]
  const bounds = frame ?? { x: 0, y: 0, width: screen.width, height: screen.height }

  const x = clampSpan(snap(point.x - width / 2), bounds.x, bounds.width, width)
  const y = clampSpan(snap(point.y - height / 2), bounds.y, bounds.height, height)
  return { delta: { x: x - left, y: y - top }, parentWidgetId: frame?.id ?? null }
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
  // Copies keep their stacking order relative to each other.
  const ordered = [...clipboard].sort((left, right) => left.zIndex - right.zIndex)
  const zOf = new Map(ordered.map((widget, index) => [widget.id, maxZ + index + 1]))
  // A pasted copy of a linked component is a new copy of it.
  const instanceIds = new Map<string, string>()
  const shiftX = options.placement?.delta.x ?? offset
  const shiftY = options.placement?.delta.y ?? offset
  return clipboard.map((widget) => {
    const copiedParentId = widget.parentWidgetId ? idMap.get(widget.parentWidgetId) : undefined
    const parentCopied = copiedParentId !== undefined
    // A root (its parent was not copied) goes where the placement says, else stays or goes to the top level.
    const rootParentId = options.placement
      ? options.placement.parentWidgetId
      : options.keepExternalParents && widget.parentWidgetId && knownIds.has(widget.parentWidgetId)
        ? widget.parentWidgetId
        : null
    const parentWidgetId = parentCopied ? (copiedParentId ?? null) : rootParentId
    return {
      id: idMap.get(widget.id),
      screenId,
      type: widget.type,
      // Only the copied roots get a number suffix; their children keep their names.
      name: parentCopied ? widget.name : copyName(widget.name || typeBaseName(widget.type)),
      parentWidgetId,
      x: Math.max(0, widget.x + shiftX),
      y: Math.max(0, widget.y + shiftY),
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation,
      zIndex: zOf.get(widget.id) ?? maxZ + 1,
      visible: widget.visible,
      locked: false,
      config: withoutTemplateKey(withNewInstanceId(structuredClone(widget.config), instanceIds), parentWidgetId),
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
  return pasteWidgetInputs(collectCopySet(widgets, selectedIds), widgets, offset, screenId, {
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

/**
 * A copy placed at the top level is a plain widget: a layout template key would
 * snap it onto the original's place (screen edge, below the header).
 */
function withoutTemplateKey(config: DesignerWidget['config'], parentWidgetId: string | null): DesignerWidget['config'] {
  if (parentWidgetId || !('layoutTemplateKey' in config)) return config
  const rest = { ...config }
  delete rest.layoutTemplateKey
  return rest
}
