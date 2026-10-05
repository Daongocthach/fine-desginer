import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { useTagListTable } from '../hooks/useTagListTable'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { widgetText as text } from '../utils/widget-values.utils'
import {
  cellBindingIndex,
  cellBindingProperty,
  formatTagReading,
  tagListSettings,
  tagTableModel,
  tagTableRowSource,
  type TagListColumn,
} from '../utils/tag-table.utils'

type Row = Record<string, unknown>
interface Column {
  /** Row field rendered in the column. */
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
}

const ALIGN_CLASS = { left: 'text-left', center: 'text-center', right: 'text-right' } as const

interface RemotePaging {
  page: number
  pageSize: number
  /** Rows on all pages. */
  total: number
  onPageChange: (page: number) => void
  /** Shown instead of rows while loading, on error or when there is nothing to list. */
  status?: string
}

export function AlarmListWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const rows = rowsFrom(widget.config.rows, [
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
  ])
  return (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.activeAlarms'))}
      columns={[
        { key: 'time', label: t('widgets.alarmList.columns.time') },
        { key: 'level', label: t('widgets.alarmList.columns.level') },
        { key: 'source', label: t('widgets.alarmList.columns.source') },
        { key: 'message', label: t('widgets.alarmList.columns.message') },
      ]}
      rows={rows}
      alarm
      config={widget.config}
    />
  )
}

export function AlarmInfoWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const severity = text(config.severity, t('widgets.severity.high'))
  return (
    <div className="flex h-full w-full gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
      <TriangleAlert className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" size={22} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <strong className="truncate">{text(config.title, t('widgets.fallback.activeAlarm'))}</strong>
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">{severity}</span>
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

const TAG_LIST_ALIGN: Partial<Record<TagListColumn, Column['align']>> = { value: 'right', quality: 'center' }

/** Tag list mode: one row per project tag, loaded and read live one page at a time. */
function TagListTable({ widget, projectId }: WidgetComponentProps) {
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
        align: TAG_LIST_ALIGN[column] ?? 'left',
      }))}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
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

function CellTagTable({ widget, values, tagSnapshot }: WidgetComponentProps) {
  const { t } = useTranslation()
  const model = tagTableModel(widget.config, t)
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
  return (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.machineStatus'))}
      columns={model.columns.map((column) => ({
        key: column.id,
        label: column.label,
        align: column.align ?? (column.kind === 'value' ? 'right' : 'left'),
      }))}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
    />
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
}) {
  if (remote) {
    return (
      <TableFrameBody
        title={title}
        columns={columns}
        rows={rows}
        alarm={alarm}
        dimmed={dimmed}
        config={config}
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
}) {
  const { t } = useTranslation()
  const hasCustomHeaderBg = typeof config.headerBackground === 'string'
  const hasCustomHeaderColor = typeof config.headerColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  const [localPage, setLocalPage] = useState(1)
  const [infiniteCount, setInfiniteCount] = useState(batchSize)

  // With a custom text color the pager follows it, so it stays readable on dark screens.
  const pagerButtonClass = `flex h-5 w-5 items-center justify-center rounded border cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
    hasCustomTextColor
      ? 'border-current/40 bg-transparent hover:bg-current/10'
      : 'border-slate-200 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700'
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

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-xl p-3 sm:p-4 shadow-xs text-slate-700 dark:text-slate-300"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      <div
        className="mb-2.5 flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"
        style={{ color: hasCustomTitleColor ? text(config.titleColor) : undefined }}
      >
        {alarm && <TriangleAlert size={16} color={text(config.iconColor, '#f59e0b')} />}
        <span className="truncate">{title}</span>
      </div>

      <div onScroll={handleScroll} className="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
        <table className="w-full table-fixed text-left text-[11px]">
          <thead className="sticky top-0 z-10">
            <tr
              className={hasCustomHeaderBg ? '' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}
              style={{
                background: hasCustomHeaderBg ? text(config.headerBackground) : undefined,
                color: hasCustomHeaderColor ? text(config.headerColor) : undefined,
              }}
            >
              {columns.map((column) => (
                <th key={column.key} className={`px-2 py-2 font-medium ${ALIGN_CLASS[column.align ?? 'left']}`}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, index) => {
              const originalIndex = startIndex + index
              return (
                <tr
                  key={originalIndex}
                  className={`border-t ${hasCustomDivider ? '' : 'border-slate-200 dark:border-slate-800/80'}`}
                  style={{
                    borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
                    // Striped rows: a light tint on every other row.
                    background: config.striped === true && index % 2 === 1 ? 'rgba(148, 163, 184, 0.10)' : undefined,
                  }}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`truncate px-2 py-2 ${ALIGN_CLASS[column.align ?? 'left']} ${dimmed?.has(`${originalIndex}:${column.key}`) ? 'opacity-50' : ''}`}
                    >
                      {formatCell(row[column.key])}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
        {remote?.status && (
          <div
            role="status"
            className={`py-3 text-center text-[11px] ${hasCustomTextColor ? 'opacity-70' : 'text-slate-400 dark:text-slate-500'}`}
          >
            {remote.status}
          </div>
        )}

        {pagingMode === 'infinite' && (
          <div className="py-2 text-center text-[10px] text-slate-400 dark:text-slate-500">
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
          className={`mt-2.5 flex shrink-0 items-center justify-between border-t pt-2 text-[10px] ${hasCustomTextColor ? '' : 'text-slate-500 dark:text-slate-400'} ${hasCustomDivider ? '' : 'border-slate-200/80 dark:border-slate-800/80'}`}
          // A custom text color (e.g. light text on a dark screen) applies to the pager too.
          style={{
            color: hasCustomTextColor ? text(config.textColor) : undefined,
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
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
            <button
              type="button"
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
            </button>
            <span
              className={`px-1.5 font-mono font-medium ${hasCustomTextColor ? '' : 'text-slate-700 dark:text-slate-300'}`}
            >
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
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
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function formatCell(value: unknown) {
  return value === undefined ? '—' : String(value)
}
function rowsFrom(value: unknown, fallback: Row[]): Row[] {
  return Array.isArray(value)
    ? value.filter((row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
    : fallback
}
