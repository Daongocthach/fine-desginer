export type DropEdge = 'before' | 'after' | 'inside'

/** Every row slot is 34 px: an h-8 (32 px) row plus a 2 px gap. Must match the classes of the rows. */
export const ROW_HEIGHT = 34
export const rowHeight = () => ROW_HEIGHT
/** Horizontal indent per tree level, in px. */
export const LEVEL_INDENT = 16
export const NO_COLLAPSED: ReadonlySet<string> = new Set()

/** x position (px) of the vertical guide line of indent `level` (1-based). */
export const guideX = (level: number) => level * LEVEL_INDENT - LEVEL_INDENT / 2
