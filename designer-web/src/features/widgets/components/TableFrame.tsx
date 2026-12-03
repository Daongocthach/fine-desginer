import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { useState } from 'react'
import { Button } from '@/common/components/ui/button'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import { widgetText as text } from '../utils/widget-values.utils'
import { TextBox } from './TextWidget'
import { resolveTextStyle } from '../utils/text-style.utils'
import { matchColumnRule, ruleTextStyle, tableBodyCellBase, tableCellDefaults, tableCellOverrides, tableLayout, type TableValueRule } from '../utils/tag-table.utils'

import { filterRowIndices, remapRowMarkers, tableFilterText } from '../utils/table-filter.utils'
import type { BodyCellKey, Column, RemotePaging, Row } from './table-frame.types'

export function TableFrame({
  title,
  columns,
  rows,
  alarm = false,
  dimmed,
  config,
  remote,
  bodyKey,
  emptyText,
}: {
  title: string
  columns: Column[]
  rows: Row[]
  alarm?: boolean
  /** Cells (`rowIndex:columnKey`) whose reading is not good quality. */
  dimmed?: ReadonlySet<string>
  config: Record<string, unknown>
  /** Server-side paging: `rows` is the current page only. */
  remote?: RemotePaging
  bodyKey?: BodyCellKey
  /** Shown below the header of a table without rows. */
  emptyText?: string
}) {
  // Bindable `filterText`: only rows with a matching visible cell stay (indexes map back to `rows`).
  const kept = filterRowIndices(
    rows,
    columns.map((column) => column.key),
    tableFilterText(config),
    formatCell,
  )
  if (kept) {
    return (
      <TableFrame
        title={title}
        columns={columns}
        rows={kept.map((index) => rows[index])}
        alarm={alarm}
        dimmed={remapRowMarkers(dimmed, kept)}
        config={{ ...config, filterText: undefined }}
        remote={remote}
        bodyKey={bodyKey && ((position, column) => bodyKey(kept[position] ?? position, column))}
        emptyText={emptyText}
      />
    )
  }
  if (remote) {
    return (
      <TableFrameBody
        title={title}
        columns={columns}
        rows={rows}
        alarm={alarm}
        dimmed={dimmed}
        config={config}
        bodyKey={bodyKey}
        pagingMode="pagination"
        pageSize={remote.pageSize}
        batchSize={remote.pageSize}
        remote={remote}
      />
    )
  }
  const pagingMode =
    config.pagingMode === 'pagination' ? 'pagination' : config.pagingMode === 'infinite' ? 'infinite' : 'all'
  const pageSize = Math.max(
    1,
    Math.min(
      100,
      typeof config.pageSize === 'number' && Number.isFinite(config.pageSize) ? Math.floor(config.pageSize) : 5,
    ),
  )
  const batchSize = Math.max(
    1,
    Math.min(
      100,
      typeof config.batchSize === 'number' && Number.isFinite(config.batchSize) ? Math.floor(config.batchSize) : 10,
    ),
  )

  const resetKey = `${pagingMode}:${pageSize}:${batchSize}`

  return (
    <TableFrameBody
      key={resetKey}
      title={title}
      columns={columns}
      rows={rows}
      alarm={alarm}
      dimmed={dimmed}
      config={config}
      bodyKey={bodyKey}
      emptyText={emptyText}
      pagingMode={pagingMode}
      pageSize={pageSize}
      batchSize={batchSize}
    />
  )
}

function TableFrameBody({
  title,
  columns,
  rows,
  alarm = false,
  dimmed,
  config,
  pagingMode,
  pageSize,
  batchSize,
  remote,
  bodyKey,
  emptyText,
}: {
  title: string
  columns: Column[]
  rows: Row[]
  alarm?: boolean
  dimmed?: ReadonlySet<string>
  config: Record<string, unknown>
  pagingMode: 'all' | 'pagination' | 'infinite'
  pageSize: number
  batchSize: number
  remote?: RemotePaging
  bodyKey?: BodyCellKey
  emptyText?: string
}) {
  const { t } = useTranslation()
  const hasCustomHeaderBg = typeof config.headerBackground === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'
  const layout = tableLayout(config)
  // Without a title the table fills the whole widget, with no padding around it.
  const showTitle = config.showTitle !== false && title !== ''
  const showColumnHeader = config.showColumnHeader !== false
  const showBorder = config.showBorder !== false

  const [localPage, setLocalPage] = useState(1)
  const [infiniteCount, setInfiniteCount] = useState(batchSize)

  // With a custom text color the pager follows it, so it stays readable on dark screens.
  const pagerButtonClass = `flex h-5 w-5 items-center justify-center rounded border p-0 text-inherit cursor-pointer transition-colors hover:text-inherit active:scale-100 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-30 ${
    hasCustomTextColor
      ? 'border-current/40 bg-transparent hover:bg-current/10'
      : 'border-hmi-border-subtle bg-hmi-surface hover:bg-hmi-surface-muted '
  }`
  const rowCount = remote ? remote.total : rows.length
  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize))
  const currentPage = Math.min(remote ? remote.page : localPage, totalPages)
  const setPage = (update: (page: number) => number) =>
    remote ? remote.onPageChange(update(currentPage)) : setLocalPage(update)

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (pagingMode !== 'infinite') return
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
    if (scrollHeight - scrollTop - clientHeight < 24) {
      setInfiniteCount((prev) => (prev < rows.length ? Math.min(rows.length, prev + batchSize) : prev))
    }
  }

  const visibleRows = remote
    ? rows
    : pagingMode === 'pagination'
      ? rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : pagingMode === 'infinite'
        ? rows.slice(0, Math.min(rows.length, infiniteCount))
        : rows

  // Remote rows are the page itself, so `dimmed` uses indexes within the page.
  const startIndex = !remote && pagingMode === 'pagination' ? (currentPage - 1) * pageSize : 0

  const rawTextColor = hasCustomTextColor ? text(config.textColor) : undefined
  const rawTitleColor = hasCustomTitleColor ? text(config.titleColor) : undefined
  const rawDividerColor = hasCustomDivider ? text(config.dividerColor) : undefined
  const dividerBorderStyle = rawDividerColor ? paintToCss(rawDividerColor, 'border') : undefined

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden text-hmi-text-secondary ${showTitle ? 'p-3 sm:p-4' : ''}`}
      style={{ color: rawTextColor ? paintFallbackColor(rawTextColor) : undefined }}
    >
      {showTitle && (
        <div className="mb-2.5 flex shrink-0 items-center gap-2 text-sm font-semibold text-hmi-text ">
          {alarm && <TriangleAlert size={16} color={paintFallbackColor(text(config.iconColor, 'var(--hmi-warn)'))} />}
          <span className="truncate" style={paintToCss(rawTitleColor, 'text')}>
            {title}
          </span>
        </div>
      )}

      <div
        onScroll={handleScroll}
        // Sized to its rows (not stretched to the widget) so the border closes under the last row; it scrolls once rows exceed the widget height.
        className={`table-scroll min-h-0 overflow-x-auto overflow-y-auto ${
          showBorder ? `rounded-lg border ${hasCustomDivider ? '' : 'border-hmi-border-subtle '}` : ''
        }`}
        style={showBorder ? dividerBorderStyle : undefined}
      >
        <table className="w-full table-fixed border-collapse text-left">
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} style={column.width ? { width: column.width } : undefined} />
            ))}
          </colgroup>
          {showColumnHeader && (
            <thead className="sticky top-0 z-10 bg-hmi-surface">
              <tr
                className={hasCustomHeaderBg ? '' : 'bg-hmi-surface-muted text-hmi-text-secondary '}
                style={{ background: hasCustomHeaderBg ? text(config.headerBackground) : undefined }}
              >
                {columns.map((column, columnIndex) => (
                  <TableCell
                    key={column.key}
                    header
                    cellKey={column.headerKey}
                    text={column.label}
                    config={config}
                    align={column.align}
                    layout={layout}
                    first={columnIndex === 0}
                    resizeId={column.resizeId}
                  />
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {visibleRows.map((row, index) => {
              const originalIndex = startIndex + index
              return (
                <tr
                  key={originalIndex}
                  className={
                    // Without a header row the first row has no line above it (the outer border or the widget edge is there).
                    layout.gridLines === 'none' || (index === 0 && !showColumnHeader)
                      ? ''
                      : `border-t ${hasCustomDivider ? '' : 'border-hmi-border-subtle '}`
                  }
                  style={{
                    ...(dividerBorderStyle ?? {}),
                    // Striped rows: a light tint on every other row.
                    background:
                      config.striped === true && index % 2 === 1
                        ? 'color-mix(in srgb, var(--hmi-neutral) 10%, transparent)'
                        : undefined,
                  }}
                >
                  {columns.map((column, columnIndex) => (
                    <TableCell
                      key={column.key}
                      cellKey={bodyKey?.(originalIndex, column.key)}
                      styleKey={column.styleKey}
                      rule={column.rules?.length ? matchColumnRule(column.rules, row[column.key]) : undefined}
                      text={formatCell(row[column.key])}
                      config={config}
                      align={column.align}
                      layout={layout}
                      first={columnIndex === 0}
                      dimmed={dimmed?.has(`${originalIndex}:${column.key}`)}
                    />
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
        {(remote?.status || (!remote && rows.length === 0 && emptyText)) && (
          <div
            role="status"
            className={`py-3 text-center text-2xs ${hasCustomTextColor ? 'opacity-70' : 'text-hmi-text-muted '}`}
          >
            {remote?.status ?? emptyText}
          </div>
        )}

        {pagingMode === 'infinite' && (
          <div className="py-2 text-center text-3xs text-hmi-text-muted">
            {visibleRows.length < rows.length
              ? t('widgets.table.loadingMore')
              : rows.length > 0
                ? t('widgets.table.allLoaded', { total: rows.length })
                : null}
          </div>
        )}
      </div>

      {pagingMode === 'pagination' && (
        <div
          className={`flex shrink-0 items-center justify-between border-t text-3xs ${
            showTitle ? 'mt-2.5 pt-2' : 'px-2 py-1.5'
          } ${hasCustomTextColor ? '' : 'text-hmi-text-muted '} ${hasCustomDivider ? '' : 'border-hmi-border-subtle/80 '}`}
          // A custom text color (e.g. light text on a dark screen) applies to the pager too.
          style={{
            color: rawTextColor ? paintFallbackColor(rawTextColor) : undefined,
            ...(dividerBorderStyle ?? {}),
          }}
        >
          <span className="truncate">
            {t('widgets.table.pageSummary', {
              current: currentPage,
              total: totalPages,
              count: rowCount,
            })}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={currentPage <= 1}
              onClick={(e) => {
                e.stopPropagation()
                setPage((p) => Math.max(1, p - 1))
              }}
              className={pagerButtonClass}
              aria-label={t('widgets.table.prevPage')}
              title={t('widgets.table.prevPage')}
            >
              <ChevronLeft size={12} />
            </Button>
            <span className={`px-1.5 font-mono font-medium ${hasCustomTextColor ? '' : 'text-hmi-text-secondary '}`}>
              {currentPage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={currentPage >= totalPages}
              onClick={(e) => {
                e.stopPropagation()
                setPage((p) => Math.min(totalPages, p + 1))
              }}
              className={pagerButtonClass}
              aria-label={t('widgets.table.nextPage')}
              title={t('widgets.table.nextPage')}
            >
              <ChevronRight size={12} />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * One table cell: a Text widget (`TextBox`) styled by the table defaults and
 * the cell's own overrides. `data-table-cell` lets the designer select it.
 */
function TableCell({
  header = false,
  cellKey,
  styleKey,
  rule,
  text: content,
  config,
  align = 'left',
  layout,
  first,
  dimmed,
  resizeId,
}: {
  header?: boolean
  cellKey?: string
  /** Column style key of a body cell (see `columnStyleKey`). */
  styleKey?: string
  /** Value rule of the column matching this cell. */
  rule?: TableValueRule
  text: string
  config: Record<string, unknown>
  align?: Column['align']
  layout: ReturnType<typeof tableLayout>
  first: boolean
  dimmed?: boolean
  resizeId?: string
}) {
  // Table defaults → column style → the cell's own override → matching value rule.
  const base = header
    ? tableCellDefaults(config, true, align)
    : tableBodyCellBase(config, styleKey !== cellKey ? styleKey : undefined, align)
  const overrides = cellKey ? tableCellOverrides(config, cellKey) : {}
  const style = resolveTextStyle(rule ? { ...overrides, ...ruleTextStyle(rule) } : overrides, base)
  const Cell = header ? 'th' : 'td'
  return (
    <Cell
      data-table-cell={cellKey}
      className={`p-0 align-middle ${dimmed ? 'opacity-50' : ''} ${resizeId ? 'relative' : ''}`}
      style={{
        background: style.background,
        borderLeft:
          layout.gridLines === 'all' && !first
            ? `1px solid ${typeof config.dividerColor === 'string' ? (isGradientPaint(config.dividerColor) ? paintFallbackColor(config.dividerColor) : config.dividerColor) : 'color-mix(in srgb, var(--hmi-neutral) 35%, transparent)'}`
            : undefined,
      }}
    >
      <div style={{ height: header ? layout.headerHeight : layout.rowHeight, padding: `0 ${layout.cellPadding}px` }}>
        <TextBox style={{ ...style, background: undefined }} text={content} inheritColor />
      </div>
      {resizeId && (
        // Designer only: dragging the right edge of a header sets the column width.
        <span
          aria-hidden="true"
          data-table-col-resize={resizeId}
          className="absolute right-0 top-0 z-10 h-full w-2 cursor-col-resize hover:bg-primary/40"
        />
      )}
    </Cell>
  )
}

function formatCell(value: unknown) {
  return value === undefined ? '—' : String(value)
}
