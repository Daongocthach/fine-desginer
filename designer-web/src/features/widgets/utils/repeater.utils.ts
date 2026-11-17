import type { DesignerWidget, WidgetAction, WidgetConfig } from '../types'
import { fillPlaceholders, fillPlaceholdersDeep, type RepeaterItem } from './repeater-placeholders.utils'

export type { RepeaterItem } from './repeater-placeholders.utils'

/*
 * REPEATER: a container whose child widgets (the item template, drawn in its
 * top-left `itemWidth` x `itemHeight` cell) repeat once per data item. Items
 * come from a bound tag holding a JSON array (`items` property, `jsonTag`
 * source), from a read-only database query (`database` source, the
 * DATA_TABLE `data*` config keys) or from JSON text in the config (`json`
 * source, e.g. `{{projects}}` inside a repeater item). The design canvas shows
 * the template only.
 */

export const REPEATER_TYPE = 'REPEATER'
export const REPEATER_MAX_ITEMS = 200
export const REPEATER_DEFAULT_MAX_ITEMS = 50
export const REPEATER_MAX_COLUMNS = 12
export const REPEATER_MAX_GAP = 200

export const REPEATER_DATA_SOURCES = ['jsonTag', 'database', 'json'] as const
export type RepeaterDataSource = (typeof REPEATER_DATA_SOURCES)[number]
export const REPEATER_DIRECTIONS = ['vertical', 'horizontal', 'grid'] as const
export type RepeaterDirection = (typeof REPEATER_DIRECTIONS)[number]

export interface RepeaterSettings {
  dataSource: RepeaterDataSource
  direction: RepeaterDirection
  /** Items per row of the grid layout. */
  columns: number
  gap: number
  itemWidth: number
  itemHeight: number
  maxItems: number
  emptyText: string
  /** JSON text of the items (`json` source): an array, usually a placeholder such as `{{projects}}`. */
  itemsJson: string
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value
  if (typeof number !== 'number' || !Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

function oneOf<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return (values as readonly unknown[]).includes(value) ? (value as T) : fallback
}

/** Settings of a REPEATER config; the item cell defaults to the widget's own width. */
export function repeaterSettings(config: WidgetConfig, size?: { width: number; height: number }): RepeaterSettings {
  const width = Math.max(1, Math.round(size?.width ?? 360))
  return {
    dataSource: oneOf(REPEATER_DATA_SOURCES, config.dataSource, 'jsonTag'),
    direction: oneOf(REPEATER_DIRECTIONS, config.direction, 'vertical'),
    columns: clampInt(config.columns, 1, REPEATER_MAX_COLUMNS, 2),
    gap: clampInt(config.gap, 0, REPEATER_MAX_GAP, 8),
    itemWidth: clampInt(config.itemWidth, 1, 4000, width),
    itemHeight: clampInt(config.itemHeight, 1, 4000, 56),
    maxItems: clampInt(config.maxItems, 1, REPEATER_MAX_ITEMS, REPEATER_DEFAULT_MAX_ITEMS),
    emptyText: typeof config.emptyText === 'string' ? config.emptyText : '',
    itemsJson: typeof config.itemsJson === 'string' ? config.itemsJson : '',
  }
}

function asItem(entry: unknown): RepeaterItem {
  return entry !== null && typeof entry === 'object' && !Array.isArray(entry)
    ? (entry as RepeaterItem)
    : { value: entry }
}

/**
 * Items of a value: an array, or a JSON text of an array (a tag value). Plain
 * values become `{ value }` items. At most `maxItems`; null when the value is
 * not an array (or invalid JSON).
 */
export function parseRepeaterItems(value: unknown, maxItems: number): RepeaterItem[] | null {
  let list = value
  if (typeof value === 'string') {
    if (!value.trim()) return []
    try {
      list = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!Array.isArray(list)) return null
  return list.slice(0, Math.max(0, maxItems)).map(asItem)
}

/** Top-left corner of item `index` inside the repeater. */
export function repeaterItemOffset(index: number, settings: RepeaterSettings): { x: number; y: number } {
  const stepX = settings.itemWidth + settings.gap
  const stepY = settings.itemHeight + settings.gap
  if (settings.direction === 'horizontal') return { x: index * stepX, y: 0 }
  if (settings.direction === 'grid')
    return { x: (index % settings.columns) * stepX, y: Math.floor(index / settings.columns) * stepY }
  return { x: 0, y: index * stepY }
}

/** Size of the area `count` items take (the scrolled content). */
export function repeaterContentSize(count: number, settings: RepeaterSettings): { width: number; height: number } {
  if (count <= 0) return { width: 0, height: 0 }
  const span = (cells: number, size: number) => cells * size + (cells - 1) * settings.gap
  if (settings.direction === 'horizontal')
    return { width: span(count, settings.itemWidth), height: settings.itemHeight }
  if (settings.direction === 'grid') {
    const columns = Math.min(count, settings.columns)
    return {
      width: span(columns, settings.itemWidth),
      height: span(Math.ceil(count / settings.columns), settings.itemHeight),
    }
  }
  return { width: settings.itemWidth, height: span(count, settings.itemHeight) }
}

export function isRepeater(widget: Pick<DesignerWidget, 'type'>): boolean {
  return typeof widget.type === 'string' && widget.type.toUpperCase() === REPEATER_TYPE
}

/** Every REPEATER above each widget (nearest first), by widget id; widgets outside any repeater are not in the map. */
function repeaterAncestors(widgets: readonly DesignerWidget[]): Map<string, string[]> {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const ancestors = new Map<string, string[]>()
  if (!widgets.some(isRepeater)) return ancestors
  for (const widget of widgets) {
    const ids: string[] = []
    const seen = new Set<string>([widget.id])
    let parentId = widget.parentWidgetId
    while (parentId && !seen.has(parentId)) {
      const parent = byId.get(parentId)
      if (!parent) break
      if (isRepeater(parent)) ids.push(parent.id)
      seen.add(parentId)
      parentId = parent.parentWidgetId
    }
    if (ids.length > 0) ancestors.set(widget.id, ids)
  }
  return ancestors
}

/**
 * Nearest REPEATER ancestor of every widget nested in one (its template
 * children and their descendants), by widget id. Widgets outside a repeater
 * are not in the map.
 */
export function repeaterOwnerIds(widgets: readonly DesignerWidget[]): Map<string, string> {
  const owners = new Map<string, string>()
  for (const [id, ids] of repeaterAncestors(widgets)) owners.set(id, ids[0])
  return owners
}

/**
 * Templates of every repeater that has children, by repeater id. A widget
 * belongs to every repeater above it, so a repeater nested in a template keeps
 * its own children in the outer template too.
 */
export function repeaterTemplates(widgets: readonly DesignerWidget[]): Map<string, DesignerWidget[]> {
  const templates = new Map<string, DesignerWidget[]>()
  const ancestors = repeaterAncestors(widgets)
  for (const widget of widgets) {
    for (const ownerId of ancestors.get(widget.id) ?? []) {
      const template = templates.get(ownerId)
      if (template) template.push(widget)
      else templates.set(ownerId, [widget])
    }
  }
  return templates
}

/** True when a template widget sits inside another repeater of the same template (that repeater fills it). */
function insideNestedRepeater(widget: DesignerWidget, byId: ReadonlyMap<string, DesignerWidget>): boolean {
  const seen = new Set<string>([widget.id])
  let parentId = widget.parentWidgetId
  while (parentId && !seen.has(parentId)) {
    const parent = byId.get(parentId)
    if (!parent) return false
    if (isRepeater(parent)) return true
    seen.add(parentId)
    parentId = parent.parentWidgetId
  }
  return false
}

/** Id of the copy of a template widget for item `index`. */
export function repeaterItemWidgetId(widgetId: string, index: number): string {
  return `${widgetId}#${index}`
}

function fillAction(action: WidgetAction, item: RepeaterItem, index: number): WidgetAction {
  const target = typeof action.target === 'string' ? fillPlaceholders(action.target, item, index) : action.target
  const config = action.config ? fillPlaceholdersDeep(action.config, item, index, true) : action.config
  return target === action.target && config === action.config ? action : { ...action, target, config }
}

/**
 * The template widgets as drawn for one item: new ids (kept unique per item),
 * positions relative to the item cell (the cell starts at the repeater's
 * top-left corner), placeholders of config strings and action params filled.
 * Widgets inside a nested repeater keep their placeholders: that repeater
 * fills them with its own item. Bindings stay as they are (same tags for every item).
 */
export function instantiateRepeaterItem(
  template: readonly DesignerWidget[],
  repeater: Pick<DesignerWidget, 'x' | 'y'>,
  item: RepeaterItem | undefined,
  index: number,
): DesignerWidget[] {
  const templateIds = new Set(template.map((widget) => widget.id))
  const byId = new Map(template.map((widget) => [widget.id, widget]))
  return template.map((widget) => {
    const fill = Boolean(item) && !insideNestedRepeater(widget, byId)
    return {
      ...widget,
      id: repeaterItemWidgetId(widget.id, index),
      parentWidgetId:
        widget.parentWidgetId && templateIds.has(widget.parentWidgetId)
          ? repeaterItemWidgetId(widget.parentWidgetId, index)
          : null,
      x: widget.x - repeater.x,
      y: widget.y - repeater.y,
      config: fill && item ? fillPlaceholdersDeep(widget.config, item, index) : widget.config,
      actions: fill && item && widget.actions ? widget.actions.map((action) => fillAction(action, item, index)) : widget.actions,
    }
  })
}
