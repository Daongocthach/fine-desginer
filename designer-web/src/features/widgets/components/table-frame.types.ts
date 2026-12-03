import type { TableValueRule } from '../utils/tag-table.utils'

export type Row = Record<string, unknown>
export interface Column {
  /** Row field rendered in the column. */
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
  /** Fixed width in px. */
  width?: number
  /** Cell key of the header cell (see `tableCellKey`); cells without a key use the table defaults. */
  headerKey?: string
  /** Style key of the column (`c:<id>`): text style every body cell starts from. */
  styleKey?: string
  /** Value rules of the column: the first match colors the body cell. */
  rules?: readonly TableValueRule[]
  /** Designer only: id of the column-width drag handle at the right edge of the header. */
  resizeId?: string
}

/** Cell key of a body cell, by the row index in `rows` and the column key. */
export type BodyCellKey = (rowIndex: number, columnKey: string) => string | undefined

export interface RemotePaging {
  page: number
  pageSize: number
  /** Rows on all pages. */
  total: number
  onPageChange: (page: number) => void
  /** Shown instead of rows while loading, on error or when there is nothing to list. */
  status?: string
}
