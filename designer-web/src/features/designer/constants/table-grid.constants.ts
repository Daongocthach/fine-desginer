/** Narrowest column the drag handle can produce (the stored minimum is 16px). */
export const MIN_COLUMN_WIDTH = 40
export const MAX_COLUMN_WIDTH = 2000
/** Width of a column without its own width, as drawn in the editor. */
export const DEFAULT_COLUMN_WIDTH = 140
/** Drag payload of a variable dragged from the tag list onto a cell. */
export const TAG_DRAG_MIME = 'application/x-fine-table-tag'
/** Row-number column of the editor grid. */
export const GUTTER_WIDTH = 44
/** Width of the "+" column after the last column. */
export const ADD_COLUMN_WIDTH = 36
export const MIN_ROW_HEIGHT = 16
/** Pointer distance before a press on a row number or column grip becomes a drag. */
export const DRAG_THRESHOLD = 4
export const MAX_ROW_HEIGHT = 200

export const GRID_CELL_INPUT_CLASS =
  'h-full w-full min-w-0 border-0 bg-transparent px-2 text-[inherit] leading-none text-inherit outline-none placeholder:text-muted-foreground/60 focus:bg-primary/5'
export const GRID_SECTION_TITLE_CLASS = 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground'
export const GRID_PANEL_CARD_CLASS = 'space-y-2.5 rounded-lg border border-border bg-background/60 p-3'
export const GRID_TAB_CLASS =
  'h-full w-full gap-1.5 rounded-none border-b-2 border-transparent bg-transparent px-2 text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary'
