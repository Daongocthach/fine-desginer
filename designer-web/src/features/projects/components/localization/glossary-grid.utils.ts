/** Grid cell editor: reads as plain text; the cell shows a selection frame only while focused. */
export const CELL_INPUT_CLASS =
  'h-9 w-full rounded-none border-0 bg-transparent px-2.5 py-0 text-sm text-foreground shadow-none outline-none placeholder:text-muted-foreground/60 hover:bg-transparent focus-visible:bg-transparent disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-100 disabled:hover:bg-transparent'
export const FOCUS_FRAME_CLASS = 'focus-within:z-[1] focus-within:shadow-[inset_0_0_0_2px_var(--color-primary)]'

export interface GlossaryRow {
  id: number
  key: string
  texts: Record<string, string>
}

export type DropTarget = { id: number; position: 'before' | 'after' }

export function isBlank(row: Pick<GlossaryRow, 'key' | 'texts'>) {
  return !row.key.trim() && Object.values(row.texts).every((text) => !text.trim())
}
