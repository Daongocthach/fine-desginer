import { ServerAlarmList } from '@/features/monitoring/components/ServerAlarmList'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { useState } from 'react'
import { Button } from '@/common/components/ui/button'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { useTagListTable } from '../hooks/useTagListTable'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { widgetText as text } from '../utils/widget-values.utils'
import { TextBox } from './TextWidget'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { resolveTextStyle } from '../utils/text-style.utils'
import {
  cellBindingIndex,
  cellBindingProperty,
  columnRules,
  columnStyleKey,
  defaultColumnAlign,
  formatTagReading,
  matchColumnRule,
  ruleTextStyle,
  tableBodyCellBase,
  tableCellDefaults,
  tableCellKey,
  tableCellOverrides,
  tableLayout,
  tagListColumnAlign,
  tagListColumnWidth,
  tagListSettings,
  tagTableModel,
  tagTableRowSource,
  type TableValueRule,
  type TagListColumn,
} from '../utils/tag-table.utils'

type Row = Record<string, unknown>
interface Column {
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
type BodyCellKey = (rowIndex: number, columnKey: string) => string | undefined

interface RemotePaging {
  page: number
  pageSize: number
  /** Rows on all pages. */
  total: number
  onPageChange: (page: number) => void
  /** Shown instead of rows while loading, on error or when there is nothing to list. */
  status?: string
}

import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { bindingDataState } from '../utils/data-state.utils'
import { filterRowIndices, remapRowMarkers, tableFilterText } from '../utils/table-filter.utils'

/** ALARM_LIST: alarm events of the alarm engine (`source: 'server'`) or rows of a bound tag. */
export function AlarmListWidget(props: WidgetComponentProps) {
  return props.widget.config.source === 'server' ? <ServerAlarmList {...props} /> : <TagAlarmListWidget {...props} />
}

function TagAlarmListWidget({ widget, values, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const listKind = config.listKind === 'events' ? 'events' : 'alarms'
  const isEvents = listKind === 'events'
  const sampleAllowed = useWidgetSampleMode(runtime)

  // Bound rows property
  const boundRowsState = bindingDataState(widget, 'rows', tagSnapshot)
  const isBound = boundRowsState !== 'unbound'

  let parsedRows: Row[] | null = null
  let parseError = false

  const rawRows = values?.rows !== undefined ? values.rows : config.rows

  if (rawRows !== undefined && rawRows !== null) {
    if (Array.isArray(rawRows)) {
      parsedRows = rawRows.filter((row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
    } else if (typeof rawRows === 'string') {
      try {
        const json = JSON.parse(rawRows)
        if (Array.isArray(json)) {
          parsedRows = json.filter((row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
        } else {
          parseError = true
        }
      } catch {
        parseError = true
      }
    } else {
      parseError = true
    }
  }

  // State determination
  const sample = !isBound && !Array.isArray(config.rows)

  if (isBound) {
    if (boundRowsState === 'pending') {
      return (
        <div role="status" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-text-muted">
          {t('widgets.alarmList.waiting', 'Đang chờ dữ liệu…')}
        </div>
      )
    }
    if (boundRowsState === 'bad') {
      return (
        <div role="alert" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-bad">
          {t('widgets.alarmList.sourceError', 'Mất kết nối nguồn dữ liệu')}
        </div>
      )
    }
    if (parseError) {
      return (
        <div role="alert" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-bad">
          {t('widgets.alarmList.invalid', 'Dữ liệu không hợp lệ')}
        </div>
      )
    }
  } else if (!sampleAllowed && sample) {
    return (
      <ChartNoData
        message={
          isEvents ? t('widgets.eventList.noSource', 'Chưa cấu hình nguồn sự kiện') : t('widgets.alarmList.noSource')
        }
      />
    )
  }

  let finalRows: Row[] = []
  if (parsedRows) {
    finalRows = parsedRows
  } else if (sample && sampleAllowed && Array.isArray(config.sampleRows)) {
    // Template illustration rows (designer and previews only).
    finalRows = (config.sampleRows as unknown[]).filter(
      (row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row),
    )
  } else if (sample && sampleAllowed) {
    finalRows = isEvents
      ? [
          {
            time: '10:30:12',
            event: t('widgets.samples.eventStart', 'Khởi động bơm P-101'),
            detail: t('widgets.samples.detailManual', 'Vận hành bằng tay'),
            user: 'admin',
          },
          {
            time: '09:15:00',
            event: t('widgets.samples.eventValve', 'Đóng van V-102'),
            detail: t('widgets.samples.detailAuto', 'Tự động theo mức nước'),
            user: 'system',
          },
        ]
      : [
          {
            time: '10:21:15',
            level: t('widgets.severity.high'),
            source: t('widgets.samples.furnace'),
            message: t('widgets.samples.highTemperature'),
          },
          {
            time: '10:18:42',
            level: t('widgets.severity.medium'),
            source: t('widgets.samples.robotCell'),
            message: t('widgets.samples.safetyDoorOpened'),
          },
        ]
  }

  if (isBound && finalRows.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-text-muted">
        {isEvents
          ? t('widgets.eventList.empty', 'Không có sự kiện gần đây')
          : t('widgets.alarmList.empty', 'Không có cảnh báo đang hoạt động')}
      </div>
    )
  }

  const columns: Column[] = Array.isArray(config.columns)
    ? (config.columns as Array<{ key: string; label?: string; width?: unknown; align?: unknown }>)
        .filter((col) => col && typeof col.key === 'string')
        .map((col) => ({
          key: col.key,
          label: col.label || col.key,
          width: typeof col.width === 'number' && col.width > 0 ? col.width : undefined,
          align: col.align === 'center' || col.align === 'right' ? col.align : undefined,
          // Value rules per row field (e.g. a colored severity cell): `config.columnRules[<key>]`.
          rules: columnRules(config, col.key),
        }))
    : isEvents
      ? [
          { key: 'time', label: t('widgets.eventList.columns.time', 'Thời gian'), width: 100 },
          { key: 'event', label: t('widgets.eventList.columns.event', 'Sự kiện'), width: 150 },
          { key: 'detail', label: t('widgets.eventList.columns.detail', 'Chi tiết') },
          { key: 'user', label: t('widgets.eventList.columns.user', 'Người dùng'), width: 100 },
        ]
      : [
          { key: 'time', label: t('widgets.alarmList.columns.time'), width: 90 },
          { key: 'level', label: t('widgets.alarmList.columns.level'), width: 100 },
          { key: 'source', label: t('widgets.alarmList.columns.source'), width: 120 },
          { key: 'message', label: t('widgets.alarmList.columns.message') },
        ]

  const showHeader = config.showHeader !== false

  const table = (
    <TableFrame
      title={
        showHeader
          ? text(
              widget.config.title,
              isEvents ? t('widgets.fallback.recentEvents', 'Nhật ký sự kiện') : t('widgets.fallback.activeAlarms'),
            )
          : ''
      }
      columns={columns}
      rows={finalRows}
      alarm={!isEvents}
      config={widget.config}
    />
  )

  return sample && sampleAllowed ? (
    <div className="relative h-full w-full">
      <SampleDataBadge />
      {table}
    </div>
  ) : (
    table
  )
}

export function AlarmInfoWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const severity = text(config.severity, t('widgets.severity.high'))
  const sample = typeof config.title !== 'string' || typeof config.message !== 'string'
  return (
    <div className="flex h-full w-full gap-3 rounded-xl border border-hmi-bad/25 bg-hmi-bad/10 p-4 text-hmi-text">
      <TriangleAlert className="mt-0.5 shrink-0 text-hmi-bad" size={22} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <strong className="truncate">{text(config.title, t('widgets.fallback.activeAlarm'))}</strong>
          <span className="rounded-full bg-hmi-bad px-2 py-0.5 text-3xs font-bold text-hmi-surface">{severity}</span>
          {sample && <SampleDataBadge className="" />}
        </div>
        <p className="mt-1 text-sm">{text(config.message, t('widgets.fallback.alarmDetails'))}</p>
        <p className="mt-2 text-xs opacity-70">
          {text(config.source, t('widgets.fallback.source'))} ·{' '}
          {text(config.time, new Date().toLocaleTimeString(locale))}
        </p>
      </div>
    </div>
  )
}

export function TagTableWidget(props: WidgetComponentProps) {
  return tagTableRowSource(props.widget.config) === 'tags' ? <TagListTable {...props} /> : <CellTagTable {...props} />
}

/** Tag list mode: one row per project tag, loaded and read live one page at a time. */
function TagListTable({ widget, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const settings = tagListSettings(widget.config)
  const [page, setPage] = useState(1)
  const { items, total, loading, error, values } = useTagListTable(widget.id, projectId, settings, page)
  const dimmed = new Set<string>()
  const rows = items.map((item, index) => {
    const reading = values[item.id]
    const quality = reading?.quality
    if (quality && quality.toLowerCase() !== 'good') dimmed.add(`${index}:value`)
    const cells: Row = {}
    for (const column of settings.columns) {
      if (column === 'value') cells.value = reading ? formatTagReading(reading.value) : undefined
      else if (column === 'quality') cells.quality = quality
      else if (column === 'updatedAt')
        cells.updatedAt = reading?.timestamp ? new Date(reading.timestamp).toLocaleTimeString(locale) : undefined
      else if (column === 'unit') cells.unit = item.unit ?? ''
      else cells[column] = item[column] ?? ''
    }
    return cells
  })
  const totalPages = Math.max(1, Math.ceil(total / settings.pageSize))
  return (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.tagList'))}
      columns={settings.columns.map((column) => ({
        key: column,
        label: t(`widgets.tagTable.tagColumns.${column}`),
        align: tagListColumnAlign(widget.config, column),
        width: tagListColumnWidth(widget.config, column),
        headerKey: tableCellKey({ kind: 'tagHeader', column }),
        rules: columnRules(widget.config, { mode: 'tags', column }),
        resizeId: runtime ? undefined : column,
      }))}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
      // One template per column styles every row of the tag list.
      bodyKey={(_, column) => tableCellKey({ kind: 'tagBody', column: column as TagListColumn })}
      remote={{
        page: Math.min(page, totalPages),
        pageSize: settings.pageSize,
        total,
        onPageChange: setPage,
        status: error
          ? t('widgets.tagTable.loadError')
          : loading
            ? t('widgets.tagTable.loading')
            : !projectId
              ? t('widgets.tagTable.noProject')
              : total === 0
                ? t('widgets.tagTable.noTags')
                : undefined,
      }}
    />
  )
}

function CellTagTable({ widget, values, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const sampleAllowed = useWidgetSampleMode(runtime)
  const stored = tagTableModel(widget.config, t)
  // Sample rows of a table without rows of its own are a designer aid only.
  const model = stored.isSample && !sampleAllowed ? { ...stored, rows: [] } : stored
  const sample = stored.isSample && sampleAllowed
  // One lookup per cell instead of scanning every binding (tables have up to 800 cells).
  const bindingIndex = cellBindingIndex(widget.bindings)
  const dimmed = new Set<string>()
  const rows = model.rows.map((row, index) => {
    const cells: Row = {}
    for (const column of model.columns) {
      const property = cellBindingProperty(row.id, column.id)
      const binding = bindingIndex.get(property)
      const staticText = row.cells[column.id]?.text
      if (binding?.tagId && values && property in values) {
        cells[column.id] = values[property]
        const quality = tagSnapshot?.[binding.tagId]?.quality
        if (quality && quality.toLowerCase() !== 'good') dimmed.add(`${index}:${column.id}`)
      } else {
        // Without a live reading (designer, disconnected tag) the static text is the placeholder.
        cells[column.id] = staticText || (binding?.tagId ? undefined : '')
      }
    }
    return cells
  })
  const table = (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.machineStatus'))}
      columns={model.columns.map((column) => {
        const ref = { mode: 'cells' as const, columnId: column.id }
        return {
          key: column.id,
          label: column.label,
          align: defaultColumnAlign(column),
          width: column.width,
          headerKey: tableCellKey({ kind: 'header', columnId: column.id }),
          styleKey: columnStyleKey(ref),
          rules: columnRules(widget.config, ref),
          resizeId: runtime ? undefined : column.id,
        }
      })}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
      emptyText={runtime ? undefined : t('widgets.tagTable.noRows')}
      bodyKey={(rowIndex, columnId) => {
        const row = model.rows[rowIndex]
        return row ? tableCellKey({ kind: 'body', rowId: row.id, columnId }) : undefined
      }}
    />
  )
  return sample ? (
    <div className="relative h-full w-full">
      <SampleDataBadge />
      {table}
    </div>
  ) : (
    table
  )
}

export { LineChartWidget, RealtimeTrendWidget } from './LineChartWidget'

function TableFrame({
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
