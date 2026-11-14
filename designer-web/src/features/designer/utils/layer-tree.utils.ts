import type { DesignerWidget } from '@/features/widgets/types'

const CONTAINER_TYPES = new Set(['GROUP', 'FRAME', 'PANEL', 'CONTAINER', 'POPUP', 'REPEATER'])

export function isContainerWidget(widget: DesignerWidget): boolean {
  return CONTAINER_TYPES.has((widget.type || '').toUpperCase()) || Boolean(widget.config?.layer)
}

export function isDescendantOf(
  checkId: string,
  ancestorId: string,
  widgetsById: ReadonlyMap<string, DesignerWidget>,
): boolean {
  let current = widgetsById.get(checkId)
  const visited = new Set<string>()
  while (current?.parentWidgetId && !visited.has(current.id)) {
    if (current.parentWidgetId === ancestorId) return true
    visited.add(current.id)
    current = widgetsById.get(current.parentWidgetId)
  }
  return false
}

/** Front-most (highest zIndex) first. */
export function sortLayers(widgets: readonly DesignerWidget[]): DesignerWidget[] {
  return [...widgets].sort((a, b) => b.zIndex - a.zIndex)
}

export interface LayerIndex {
  widgetsById: Map<string, DesignerWidget>
  /** Children of each widget, front-most first. */
  childrenByParentId: Map<string, DesignerWidget[]>
  roots: DesignerWidget[]
}

/** Parent/child lookups built once per widget list instead of filtering all widgets for every tree node. */
export function buildLayerIndex(widgets: readonly DesignerWidget[]): LayerIndex {
  const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]))
  const childrenByParentId = new Map<string, DesignerWidget[]>()
  const roots: DesignerWidget[] = []
  for (const widget of widgets) {
    if (!widget.parentWidgetId) {
      roots.push(widget)
      continue
    }
    const siblings = childrenByParentId.get(widget.parentWidgetId)
    if (siblings) siblings.push(widget)
    else childrenByParentId.set(widget.parentWidgetId, [widget])
  }
  for (const [parentId, children] of childrenByParentId) childrenByParentId.set(parentId, sortLayers(children))
  return { widgetsById, childrenByParentId, roots: sortLayers(roots) }
}

/** Roots whose name (or a descendant's name) contains `query`; all roots when the query is empty. */
export function filterLayerRoots(index: LayerIndex, query: string): DesignerWidget[] {
  const q = query.trim().toLowerCase()
  if (!q) return index.roots
  // Each widget is checked once, however deep the tree is.
  const matches = new Map<string, boolean>()
  const matchesQuery = (widget: DesignerWidget): boolean => {
    const known = matches.get(widget.id)
    if (known !== undefined) return known
    matches.set(widget.id, false) // Guards against parent cycles in malformed documents.
    const result =
      (widget.name || widget.type).toLowerCase().includes(q) ||
      (index.childrenByParentId.get(widget.id) ?? []).some(matchesQuery)
    matches.set(widget.id, result)
    return result
  }
  return index.roots.filter(matchesQuery)
}

/**
 * One rendered row of the flattened layer tree. `depth` 0 is the screen row,
 * root widgets are depth 1. `guides[k]` tells whether the vertical guide line of
 * indent level `k + 1` continues through this row (its ancestor has a next sibling).
 */
export type LayerTreeRow =
  | { kind: 'screen'; key: string }
  | {
      kind: 'widget'
      key: string
      widget: DesignerWidget
      depth: number
      isLast: boolean
      guides: boolean[]
      isContainer: boolean
      hasChildren: boolean
      collapsed: boolean
    }
  | { kind: 'empty'; key: string; depth: number; guides: boolean[] }

export interface LayerTreeRows {
  rows: LayerTreeRow[]
  /** Row index of every rendered widget. */
  indexById: Map<string, number>
}

export const SCREEN_ROOT_ID = '__screen-root__'

/** Flattens the visible part of the tree (respecting collapsed nodes) into rows for a virtualized list. */
export function flattenLayerTree(
  index: LayerIndex,
  roots: readonly DesignerWidget[],
  collapsed: ReadonlySet<string>,
): LayerTreeRows {
  const rows: LayerTreeRow[] = [{ kind: 'screen', key: SCREEN_ROOT_ID }]
  const indexById = new Map<string, number>()
  if (collapsed.has(SCREEN_ROOT_ID)) return { rows, indexById }

  const visit = (siblings: readonly DesignerWidget[], depth: number, guides: boolean[]) => {
    siblings.forEach((widget, position) => {
      // Malformed documents may contain parent cycles; render each widget once.
      if (indexById.has(widget.id)) return
      const isLast = position === siblings.length - 1
      const children = index.childrenByParentId.get(widget.id) ?? []
      const isContainer = isContainerWidget(widget)
      const isCollapsed = collapsed.has(widget.id)
      indexById.set(widget.id, rows.length)
      rows.push({
        kind: 'widget',
        key: widget.id,
        widget,
        depth,
        isLast,
        guides,
        isContainer,
        hasChildren: children.length > 0,
        collapsed: isCollapsed,
      })
      if (isCollapsed || !(isContainer || children.length > 0)) return
      const childGuides = [...guides, !isLast]
      if (children.length === 0)
        rows.push({ kind: 'empty', key: `${widget.id}::empty`, depth: depth + 1, guides: childGuides })
      else visit(children, depth + 1, childGuides)
    })
  }
  visit(roots, 1, [])
  return { rows, indexById }
}
