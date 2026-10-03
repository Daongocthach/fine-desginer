import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { widgetText as text } from '../utils/widget-values.utils'
import { cellBinding, cellBindingProperty, tagTableModel } from '../utils/tag-table.utils'

type Row = Record<string, unknown>
interface Column {
  /** Row field rendered in the column. */
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
}

const ALIGN_CLASS = { left: 'text-left', center: 'text-center', right: 'text-right' } as const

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

export function TagTableWidget({ widget, values, tagSnapshot }: WidgetComponentProps) {
  const { t } = useTranslation()
  const model = tagTableModel(widget.config, t)
  const dimmed = new Set<string>()
  const rows = model.rows.map((row, index) => {
    const cells: Row = {}
    for (const column of model.columns) {
      const property = cellBindingProperty(row.id, column.id)
      const binding = cellBinding(widget.bindings, row.id, column.id)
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

const SAMPLE_TREND_POINTS = [20, 35, 25, 45, 60, 40, 55, 70, 65, 80, 75, 85]

export function RealtimeTrendWidget({ widget, value, values }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const color = text(config.color, '#2563eb')
  const title = text(config.title, t('widgets.fallback.productionTrend'))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomSecondary = typeof config.secondaryTextColor === 'string'
  const hasCustomGrid = typeof config.gridColor === 'string'

  const min = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const max = typeof config.max === 'number' && Number.isFinite(config.max) && config.max > min ? config.max : 100
  const unit = typeof config.unit === 'string' ? config.unit : ''

  const rawValue =
    typeof value === 'number'
      ? value
      : typeof values?.value === 'number'
        ? values.value
        : typeof values?.series === 'number'
          ? values.series
          : typeof config.value === 'number'
            ? config.value
            : undefined

  const [prevValue, setPrevValue] = useState<number | undefined>(undefined)
  const [history, setHistory] = useState<number[]>([])

  if (rawValue !== undefined && Number.isFinite(rawValue) && rawValue !== prevValue) {
    setPrevValue(rawValue)
    setHistory((prev) => [...prev, rawValue].slice(-30))
  }

  const isLive = rawValue !== undefined && Number.isFinite(rawValue)
  const points = isLive && history.length > 0 ? history : SAMPLE_TREND_POINTS
  const range = max > min ? max - min : 1

  const polylineCoords = points.map((val, idx) => {
    const x = points.length > 1 ? (idx / (points.length - 1)) * 400 : 200
    const clamped = Math.min(max, Math.max(min, val))
    const y = 120 - ((clamped - min) / range) * 90
    return { x, y }
  })
  const polylinePoints = polylineCoords.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const lastCoord = polylineCoords[polylineCoords.length - 1]

  return (
    <div
      className="flex h-full w-full flex-col rounded-xl p-4 shadow-xs text-slate-800 dark:text-slate-100"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <strong className="truncate">{title}</strong>
          {isLive && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isLive ? (
            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
              {rawValue}
              {unit ? ` ${unit}` : ''}
            </span>
          ) : (
            <span
              className="text-[10px] text-slate-500 dark:text-slate-400"
              style={{ color: hasCustomSecondary ? text(config.secondaryTextColor) : undefined }}
            >
              {t('widgets.trend.lastHour')}
            </span>
          )}
        </div>
      </div>
      <svg viewBox="0 0 400 140" className="min-h-0 flex-1">
        <g
          stroke={hasCustomGrid ? text(config.gridColor) : 'currentColor'}
          className={hasCustomGrid ? '' : 'text-slate-200 dark:text-slate-800'}
          strokeWidth="1"
        >
          {[20, 50, 80, 110].map((y) => (
            <line key={y} x1="0" x2="400" y1={y} y2={y} />
          ))}
        </g>
        <polyline
          points={polylinePoints}
          fill="none"
          stroke={color}
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
        {isLive && lastCoord && (
          <circle cx={lastCoord.x} cy={lastCoord.y} r="4" fill={color} className="animate-ping opacity-75" />
        )}
        {isLive && lastCoord && <circle cx={lastCoord.x} cy={lastCoord.y} r="3.5" fill={color} />}
      </svg>
    </div>
  )
}

function TableFrame({
  title,
  columns,
  rows,
  alarm = false,
  dimmed,
  config,
}: {
  title: string
  columns: Column[]
  rows: Row[]
  alarm?: boolean
  /** Cells (`rowIndex:columnKey`) whose reading is not good quality. */
  dimmed?: ReadonlySet<string>
  config: Record<string, unknown>
}) {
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
}) {
  const { t } = useTranslation()
  const hasCustomHeaderBg = typeof config.headerBackground === 'string'
  const hasCustomHeaderColor = typeof config.headerColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  const [page, setPage] = useState(1)
  const [infiniteCount, setInfiniteCount] = useState(batchSize)

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, totalPages)

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (pagingMode !== 'infinite') return
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
    if (scrollHeight - scrollTop - clientHeight < 24) {
      setInfiniteCount((prev) => (prev < rows.length ? Math.min(rows.length, prev + batchSize) : prev))
    }
  }

  const visibleRows =
    pagingMode === 'pagination'
      ? rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : pagingMode === 'infinite'
        ? rows.slice(0, Math.min(rows.length, infiniteCount))
        : rows

  const startIndex = pagingMode === 'pagination' ? (currentPage - 1) * pageSize : 0

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-xl p-3 sm:p-4 shadow-xs text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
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
                  style={{ borderColor: hasCustomDivider ? text(config.dividerColor) : undefined }}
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
        <div className="mt-2.5 flex shrink-0 items-center justify-between border-t border-slate-200/80 pt-2 text-[10px] text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
          <span className="truncate">
            {t('widgets.table.pageSummary', {
              current: currentPage,
              total: totalPages,
              count: rows.length,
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
              className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed transition-colors"
              aria-label={t('widgets.table.prevPage')}
              title={t('widgets.table.prevPage')}
            >
              <ChevronLeft size={12} />
            </button>
            <span className="px-1.5 font-mono font-medium text-slate-700 dark:text-slate-300">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={(e) => {
                e.stopPropagation()
                setPage((p) => Math.min(totalPages, p + 1))
              }}
              className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed transition-colors"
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
