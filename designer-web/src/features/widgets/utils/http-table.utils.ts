/**
 * How a column shows its value: plain text, a date-time, a status pill (true/false), or badges
 * (one pill per item of an array or a single string).
 */
export const HTTP_TABLE_COLUMN_KINDS = ['text', 'datetime', 'status', 'badge'] as const
export type HttpTableColumnKind = (typeof HTTP_TABLE_COLUMN_KINDS)[number]

/** One column of an HTTP table: its header, the path of its value, and optional display details. */
export interface HttpTableColumn {
  title: string
  path: string
  kind?: HttpTableColumnKind
  /**
   * Second, smaller line under the value: a path (`username`), or a template with `{path}` parts
   * (`@{username} · {email}`) whose empty parts are dropped with their ` · ` separator.
   */
  subPath?: string
}

export const HTTP_TABLE_PAGE_SIZES = [5, 10, 20, 50] as const
export const HTTP_TABLE_REFRESH_OPTIONS = [0, 5000, 10000, 30000, 60000] as const

export interface HttpTableSettings {
  /** Name of the HTTP_API datasource to call; empty until one is chosen. */
  datasource: string
  columns: HttpTableColumn[]
  pageSize: number
  refreshMs: number
  showSearch: boolean
  /** Panel header above the table (title and subtitle left, search right); off by default. */
  showHeader: boolean
  title: string
  subtitle: string
  /** Space (px) kept free at the right of the header, for buttons laid over the widget. */
  headerInsetRight: number
  /** Body row height in px; 0 keeps the natural height. */
  rowHeight: number
  /** Base font size in px; every text of the widget scales from it. */
  fontSize: number
}

export const HTTP_TABLE_DEFAULT_PAGE_SIZE = 10
export const HTTP_TABLE_DEFAULT_FONT_SIZE = 12

function nonNegative(value: unknown, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(value, max) : 0
}

/** Reads the widget config, keeping only values the widget can use. */
export function httpTableSettings(config: Record<string, unknown>): HttpTableSettings {
  const pageSize = config.httpPageSize
  const refresh = config.httpRefreshMs
  return {
    datasource: typeof config.httpDatasource === 'string' ? config.httpDatasource : '',
    columns: readHttpTableColumns(config.httpColumns),
    pageSize: (HTTP_TABLE_PAGE_SIZES as readonly unknown[]).includes(pageSize)
      ? (pageSize as number)
      : HTTP_TABLE_DEFAULT_PAGE_SIZE,
    refreshMs: (HTTP_TABLE_REFRESH_OPTIONS as readonly unknown[]).includes(refresh) ? (refresh as number) : 0,
    showSearch: config.httpShowSearch !== false,
    showHeader: config.httpShowHeader === true,
    title: typeof config.title === 'string' ? config.title.trim() : '',
    subtitle: typeof config.httpSubtitle === 'string' ? config.httpSubtitle.trim() : '',
    headerInsetRight: nonNegative(config.httpHeaderInsetRight, 2000),
    rowHeight: nonNegative(config.rowHeight, 400),
    fontSize: nonNegative(config.fontSize, 96) || HTTP_TABLE_DEFAULT_FONT_SIZE,
  }
}

const SUB_TEMPLATE_PART = /\{([^{}]+)\}/g

/** Second line of a cell: the value at `subPath`, or its `{path}` template filled in. */
export function httpTableSubText(row: unknown, subPath: string): string {
  if (!subPath.includes('{')) return formatHttpTableCell(readHttpTableValue(row, subPath))
  const filled = subPath.replace(SUB_TEMPLATE_PART, (_, path: string) => {
    const text = formatHttpTableCell(readHttpTableValue(row, path.trim()))
    return text === '—' ? '\u0000' : text
  })
  // A part whose value is empty is dropped together with its separator ("@{username} · {email}" → "@Thach").
  const parts = filled
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part && !part.includes('\u0000'))
  return parts.length > 0 ? parts.join(' · ') : '—'
}

function readHttpTableColumns(value: unknown): HttpTableColumn[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const { title, path, kind, subPath } = item as Record<string, unknown>
    if (typeof path !== 'string' || !path.trim()) return []
    const column: HttpTableColumn = {
      title: typeof title === 'string' && title.trim() ? title : path,
      path: path.trim(),
      kind: (HTTP_TABLE_COLUMN_KINDS as readonly unknown[]).includes(kind) ? (kind as HttpTableColumnKind) : 'text',
    }
    if (typeof subPath === 'string' && subPath.trim()) column.subPath = subPath.trim()
    return [column]
  })
}

/** What one cell shows: the main text, an optional second line, a status tone, or badges. */
export interface HttpTableCellView {
  text: string
  subText?: string
  tone?: 'ok' | 'bad'
  badges?: string[]
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
}

/** Display of a column's value for one row, by the column kind. */
export function httpTableCellView(row: unknown, column: HttpTableColumn, locale = 'en-GB'): HttpTableCellView {
  const value = readHttpTableValue(row, column.path)
  const subText = column.subPath ? httpTableSubText(row, column.subPath) : undefined
  switch (column.kind ?? 'text') {
    case 'status':
      return value === true || value === false
        ? { text: value ? 'Active' : 'Inactive', tone: value ? 'ok' : 'bad', subText }
        : { text: formatHttpTableCell(value), subText }
    case 'badge': {
      const items = (Array.isArray(value) ? value : [value])
        .map((item) => formatHttpTableCell(item))
        .filter((text) => text !== '—')
      return items.length > 0 ? { text: items.join(', '), badges: items, subText } : { text: '—', subText }
    }
    case 'datetime': {
      const date = typeof value === 'string' ? new Date(value) : null
      const text = date && !Number.isNaN(date.getTime()) ? date.toLocaleString(locale, DATE_FORMAT) : formatHttpTableCell(value)
      return { text, subText }
    }
    default:
      return { text: formatHttpTableCell(value), subText }
  }
}

/** Path tokens: `a.b`, `a[0]`, `roles[0].name`. Anything else is not a valid path. */
export function parseHttpTablePath(path: string): Array<string | number> {
  const tokens: Array<string | number> = []
  const pattern = /([^.[\]]+)|\[(\d+)\]/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(path)) !== null) {
    tokens.push(match[2] !== undefined ? Number(match[2]) : match[1])
  }
  return tokens
}

/**
 * Value of `path` in `row`. When a key is read from an array (`roles.name`), every element is read and
 * the results are joined with ", ". An array at the end of the path is joined the same way.
 */
export function readHttpTableValue(row: unknown, path: string): unknown {
  return resolveTokens(row, parseHttpTablePath(path))
}

function resolveTokens(value: unknown, tokens: Array<string | number>): unknown {
  if (tokens.length === 0) return value
  const [head, ...rest] = tokens
  if (Array.isArray(value) && typeof head === 'string') {
    return value.map((item) => resolveTokens(item, tokens)).flat()
  }
  if (value === null || typeof value !== 'object') return undefined
  return resolveTokens((value as Record<string | number, unknown>)[head], rest)
}

/** Text of a cell: "—" for empty values, arrays joined with ", ", objects as JSON. */
export function formatHttpTableCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (Array.isArray(value)) {
    const parts = value.map((item) => formatHttpTableCell(item)).filter((text) => text !== '—')
    return parts.length > 0 ? parts.join(', ') : '—'
  }
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** Rows whose cell text contains the search text (case-insensitive) in at least one column. */
export function filterHttpTableRows(rows: unknown[], columns: HttpTableColumn[], search: string): unknown[] {
  const needle = search.trim().toLocaleLowerCase()
  if (!needle) return rows
  return rows.filter((row) =>
    columns.some((column) =>
      formatHttpTableCell(readHttpTableValue(row, column.path)).toLocaleLowerCase().includes(needle),
    ),
  )
}
