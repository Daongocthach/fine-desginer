/**
 * NAV_MENU: vertical navigation menu (tree) of a master screen. Each item opens
 * a screen; the item targeting the shown screen is the current one, its parent
 * items are highlighted with it and the branches on that path open. The widget
 * lays the rows out itself, so a closed branch takes no room.
 */
export const NAV_MENU_TYPE = 'NAV_MENU'
export const MAX_NAV_MENU_ITEMS = 60
/** Levels of items: a top item, its children and their children. */
export const MAX_NAV_MENU_DEPTH = 3

/** `auto`: open while the current screen is inside the branch. `always`: always open. */
export type NavMenuExpand = 'auto' | 'always'
/**
 * `nested`: children drawn indented under the item. `section`: children drawn
 * as their own block below the top item holding this item (e.g. the sets of a
 * line, shown only while the line is open).
 */
export type NavMenuChildrenDisplay = 'nested' | 'section'

export interface NavMenuItem {
  id: string
  label: string
  /** Lucide icon name. */
  icon?: string
  targetScreenId?: string
  expand: NavMenuExpand
  /** Short text in a small rounded square, drawn instead of the icon (e.g. a set number). */
  marker?: string
  /** Small text on the right of the label (e.g. SOON). */
  tag?: string
  /** Shown faded and not clickable (features not ready yet). */
  disabled?: boolean
  /** Draws a divider line above the item. */
  dividerBefore?: boolean
  childrenDisplay: NavMenuChildrenDisplay
  children: NavMenuItem[]
}

export interface NavMenuStyle {
  itemHeight: number
  itemGap: number
  /** Left offset of the children of an item. */
  indent: number
  radius: number
  paddingX: number
  iconSize: number
  iconGap: number
  fontSize: number
  fontWeight: number
  fontFamily?: string
  textColor: string
  /** Icon color; the text color when not set. */
  iconColor?: string
  hoverBackground: string
  activeBackground: string
  activeTextColor: string
  activeIconColor?: string
  activeIndicatorColor: string
  /** Width of the bar on the left of the current item; 0 hides it. */
  indicatorWidth: number
  /** Vertical line on the left of an open branch; transparent hides it. */
  guideColor: string
  dividerColor: string
  /** Space above and below a divider. */
  dividerSpacing: number
  /** Parent items of the current item get the current style too. */
  highlightParents: boolean
  markerSize: number
  markerRadius: number
  markerFontSize: number
  markerBackground: string
  markerColor: string
  /** Marker of the current item; the left bar color when not set. */
  activeMarkerBackground?: string
  activeMarkerColor: string
  tagFontSize: number
  /** Opacity of disabled items. */
  disabledOpacity: number
}

export interface NavMenuConfig extends NavMenuStyle {
  items: NavMenuItem[]
  /** Designer only: screen treated as the shown one, to design the open branches. */
  previewScreenId?: string
}

/** Defaults: the dark plant sidebar style (slate rows, orange bar on the current item). */
export const NAV_MENU_DEFAULT_STYLE: NavMenuStyle = {
  itemHeight: 44,
  itemGap: 4,
  indent: 27,
  radius: 8,
  paddingX: 12,
  iconSize: 18,
  iconGap: 11,
  fontSize: 14,
  fontWeight: 750,
  textColor: 'rgb(156, 174, 187)',
  hoverBackground: 'rgba(255, 255, 255, 0.04)',
  activeBackground: 'rgb(24, 37, 51)',
  activeTextColor: '#ffffff',
  activeIndicatorColor: 'rgb(243, 106, 47)',
  indicatorWidth: 4,
  guideColor: 'rgb(42, 61, 77)',
  dividerColor: 'rgb(35, 51, 66)',
  dividerSpacing: 14,
  highlightParents: true,
  markerSize: 21,
  markerRadius: 6,
  markerFontSize: 11,
  markerBackground: 'rgb(32, 49, 67)',
  markerColor: 'rgb(169, 186, 200)',
  activeMarkerColor: '#ffffff',
  tagFontSize: 8,
  disabledOpacity: 0.44,
}

export const NAV_MENU_DEFAULT_CONFIG = { items: [] as NavMenuItem[], background: 'transparent' }

export type NavMenuNumberKey =
  | 'itemHeight'
  | 'itemGap'
  | 'indent'
  | 'radius'
  | 'paddingX'
  | 'iconSize'
  | 'iconGap'
  | 'fontSize'
  | 'fontWeight'
  | 'indicatorWidth'
  | 'dividerSpacing'
  | 'markerSize'
  | 'markerRadius'
  | 'markerFontSize'
  | 'tagFontSize'
  | 'disabledOpacity'
export type NavMenuColorKey =
  | 'textColor'
  | 'iconColor'
  | 'hoverBackground'
  | 'activeBackground'
  | 'activeTextColor'
  | 'activeIconColor'
  | 'activeIndicatorColor'
  | 'guideColor'
  | 'dividerColor'
  | 'markerBackground'
  | 'markerColor'
  | 'activeMarkerBackground'
  | 'activeMarkerColor'

/** Allowed range of each number setting. */
export const NAV_MENU_NUMBER_RANGES: Record<NavMenuNumberKey, { min: number; max: number }> = {
  itemHeight: { min: 20, max: 120 },
  itemGap: { min: 0, max: 40 },
  indent: { min: 0, max: 80 },
  radius: { min: 0, max: 40 },
  paddingX: { min: 0, max: 40 },
  iconSize: { min: 8, max: 48 },
  iconGap: { min: 0, max: 40 },
  fontSize: { min: 8, max: 40 },
  fontWeight: { min: 100, max: 900 },
  indicatorWidth: { min: 0, max: 16 },
  dividerSpacing: { min: 0, max: 60 },
  markerSize: { min: 8, max: 48 },
  markerRadius: { min: 0, max: 24 },
  markerFontSize: { min: 6, max: 24 },
  tagFontSize: { min: 6, max: 24 },
  disabledOpacity: { min: 0, max: 1 },
}

const COLOR_KEYS: readonly NavMenuColorKey[] = [
  'textColor',
  'iconColor',
  'hoverBackground',
  'activeBackground',
  'activeTextColor',
  'activeIconColor',
  'activeIndicatorColor',
  'guideColor',
  'dividerColor',
  'markerBackground',
  'markerColor',
  'activeMarkerBackground',
  'activeMarkerColor',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/** Items of a stored list: malformed ones dropped, at most MAX_NAV_MENU_ITEMS in all. */
function itemsOf(raw: unknown, depth: number, budget: { left: number }, seen: Set<string>): NavMenuItem[] {
  if (!Array.isArray(raw) || depth > MAX_NAV_MENU_DEPTH) return []
  const items: NavMenuItem[] = []
  for (const entry of raw) {
    if (budget.left <= 0) break
    if (!isRecord(entry)) continue
    let id = nonEmptyString(entry.id) ?? `item-${depth}-${items.length}`
    while (seen.has(id)) id = `${id}-dup`
    seen.add(id)
    budget.left -= 1
    const item: NavMenuItem = {
      id,
      label: typeof entry.label === 'string' ? entry.label : '',
      expand: entry.expand === 'always' ? 'always' : 'auto',
      childrenDisplay: entry.childrenDisplay === 'section' ? 'section' : 'nested',
      children: itemsOf(entry.children, depth + 1, budget, seen),
    }
    const icon = nonEmptyString(entry.icon)
    if (icon) item.icon = icon
    const target = nonEmptyString(entry.targetScreenId)
    if (target) item.targetScreenId = target
    if (entry.dividerBefore === true) item.dividerBefore = true
    const marker = nonEmptyString(entry.marker)
    if (marker) item.marker = marker.slice(0, 3)
    const tag = nonEmptyString(entry.tag)
    if (tag) item.tag = tag.slice(0, 12)
    if (entry.disabled === true) item.disabled = true
    items.push(item)
  }
  return items
}

function clampNumber(value: unknown, fallback: number, range: { min: number; max: number }): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(range.max, Math.max(range.min, value))
}

/** Safe read of a menu's config: every style setting falls back to the default. */
export function navMenuConfigOf(config: unknown): NavMenuConfig {
  const source = isRecord(config) ? config : {}
  const style: NavMenuStyle = { ...NAV_MENU_DEFAULT_STYLE }
  for (const key of Object.keys(NAV_MENU_NUMBER_RANGES) as NavMenuNumberKey[])
    style[key] = clampNumber(source[key], NAV_MENU_DEFAULT_STYLE[key], NAV_MENU_NUMBER_RANGES[key])
  for (const key of COLOR_KEYS) {
    const value = nonEmptyString(source[key])
    if (value) style[key] = value
  }
  const fontFamily = nonEmptyString(source.fontFamily)
  if (fontFamily) style.fontFamily = fontFamily
  if (typeof source.highlightParents === 'boolean') style.highlightParents = source.highlightParents
  const result: NavMenuConfig = {
    ...style,
    items: itemsOf(source.items, 1, { left: MAX_NAV_MENU_ITEMS }, new Set()),
  }
  const previewScreenId = nonEmptyString(source.previewScreenId)
  if (previewScreenId) result.previewScreenId = previewScreenId
  return result
}

/**
 * Ids from the top item down to the first item (depth first, in menu order)
 * that targets `screenId`; empty when no item does.
 */
export function navMenuActivePath(items: readonly NavMenuItem[], screenId: string | undefined): string[] {
  if (!screenId) return []
  for (const item of items) {
    if (item.targetScreenId === screenId) return [item.id]
    const below = navMenuActivePath(item.children, screenId)
    if (below.length) return [item.id, ...below]
  }
  return []
}

export type NavMenuItemState = 'current' | 'parent' | 'none'

/** How an item is drawn for the current path: the current item, one of its parents, or plain. */
export function navMenuItemState(itemId: string, activePath: readonly string[]): NavMenuItemState {
  const index = activePath.indexOf(itemId)
  if (index < 0) return 'none'
  return index === activePath.length - 1 ? 'current' : 'parent'
}

/** Whether a branch is open: always-open items, items on the current path, or toggled open by the user. */
export function isNavMenuItemOpen(
  item: NavMenuItem,
  activePath: readonly string[],
  toggled: Readonly<Record<string, boolean>> = {},
): boolean {
  if (!item.children.length) return false
  if (item.id in toggled) return toggled[item.id] === true
  return item.expand === 'always' || activePath.includes(item.id)
}

/**
 * Section items inside `item` (itself included) that are open, in menu order:
 * their children are drawn as blocks after the top item `item`.
 */
export function navMenuOpenSections(
  item: NavMenuItem,
  activePath: readonly string[],
  toggled: Readonly<Record<string, boolean>> = {},
): NavMenuItem[] {
  const sections: NavMenuItem[] = []
  const visit = (current: NavMenuItem) => {
    if (current.childrenDisplay === 'section' && isNavMenuItemOpen(current, activePath, toggled)) sections.push(current)
    for (const child of current.children) visit(child)
  }
  visit(item)
  return sections
}

/** Every screen the menu opens (for reference checks and the agent). */
export function navMenuTargetIds(items: readonly NavMenuItem[]): string[] {
  const ids = new Set<string>()
  const visit = (list: readonly NavMenuItem[]) => {
    for (const item of list) {
      if (item.targetScreenId) ids.add(item.targetScreenId)
      visit(item.children)
    }
  }
  visit(items)
  return [...ids]
}

export function isNavMenu(widget: { type?: unknown }): boolean {
  return typeof widget.type === 'string' && widget.type.toUpperCase() === NAV_MENU_TYPE
}
