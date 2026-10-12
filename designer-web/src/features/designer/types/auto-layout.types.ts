/**
 * Auto layout of a container widget, stored in `widget.config.autoLayout`.
 * Widget geometry stays absolute screen pixels: the layout engine
 * (`auto-layout.utils.ts`) writes the computed x/y/width/height of every child,
 * so preview, runtime and the server keep working on plain coordinates.
 */
export type AutoLayoutMode = 'flex' | 'grid'
export type AutoLayoutDirection = 'row' | 'column'
/** Cross-axis alignment; `stretch` fills the line with children that have no explicit size mode. */
export type AutoLayoutAlign = 'start' | 'center' | 'end' | 'stretch'
export type AutoLayoutJustify = 'start' | 'center' | 'end' | 'between'

export interface AutoLayoutPadding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface AutoLayoutConfig {
  mode: AutoLayoutMode
  /** Flex only. Default `row`. */
  direction?: AutoLayoutDirection
  /** Space between children (and between lines/tracks), px. */
  gap?: number
  padding?: number | Partial<AutoLayoutPadding>
  align?: AutoLayoutAlign
  /** Flex only. */
  justify?: AutoLayoutJustify
  /** Flex only: children move to the next line when they do not fit. */
  wrap?: boolean
  /** Grid only: track sizes, `<n>fr` or `<n>px` (e.g. `['1fr', '1fr', '240px']`). */
  columns?: string[]
  /** Grid only: row tracks; missing rows are `1fr`. */
  rows?: string[]
}

/** `fixed` keeps the widget's own size; `fill` takes the free space (or the whole parent outside auto layout). */
export type LayoutSizeMode = 'fixed' | 'fill'

/**
 * Constraint of a freely placed widget (parent without auto layout) when its
 * parent is resized: keep the distance to the start edge, the end edge or the
 * center, or `stretch` to keep both distances.
 */
export type LayoutAnchorX = 'left' | 'center' | 'right' | 'stretch'
export type LayoutAnchorY = 'top' | 'center' | 'bottom' | 'stretch'

/** How a widget is sized inside its parent, stored in `widget.config.layoutItem`. */
export interface LayoutItemConfig {
  width?: LayoutSizeMode
  height?: LayoutSizeMode
  /** Share of the free space among `fill` children of a flex line. Default 1. */
  grow?: number
  minWidth?: number
  maxWidth?: number
  minHeight?: number
  maxHeight?: number
  /** Grid only. Default 1. */
  columnSpan?: number
  rowSpan?: number
  /** Free placement only (ignored inside auto layout). Unset keeps the widget where it is. */
  anchorX?: LayoutAnchorX
  anchorY?: LayoutAnchorY
}
