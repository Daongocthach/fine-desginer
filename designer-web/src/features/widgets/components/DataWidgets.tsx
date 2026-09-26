import { TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { useWidgetLocale } from '../widget-locale'
import { widgetText as text } from './widget-values'

type Row = Record<string, unknown>

export function AlarmListWidget({ widget }: WidgetComponentProps) {
  const rows = rowsFrom(widget.config.rows, [
    { time: '10:21:15', level: 'High', source: 'Furnace X1', message: 'Temperature high limit exceeded' },
    { time: '10:18:42', level: 'Medium', source: 'Robot Cell A', message: 'Safety door opened' },
  ])
  return (
    <TableFrame
      title={text(widget.config.title, 'Active Alarms')}
      columns={['Time', 'Level', 'Source', 'Message']}
      rows={rows}
      alarm
      config={widget.config}
    />
  )
}

export function AlarmInfoWidget({ widget }: WidgetComponentProps) {
  const locale = useWidgetLocale()
  const config = widget.config
  const severity = text(config.severity, 'High')
  return (
    <div className="flex h-full w-full gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
      <TriangleAlert className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" size={22} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <strong className="truncate">{text(config.title, 'Active alarm')}</strong>
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">{severity}</span>
        </div>
        <p className="mt-1 text-sm">{text(config.message, 'Alarm details')}</p>
        <p className="mt-2 text-xs opacity-70">
          {text(config.source, 'Source')} · {text(config.time, new Date().toLocaleTimeString(locale))}
        </p>
      </div>
    </div>
  )
}

export function TagTableWidget({ widget }: WidgetComponentProps) {
  const rows = rowsFrom(widget.config.rows, [
    { machine: 'Loader', status: 'Running', value: '12.6 s' },
    { machine: 'Furnace X1', status: 'Running', value: '850 °C' },
    { machine: 'Robot Cell A', status: 'Running', value: '125 pcs/min' },
    { machine: 'Palletizer', status: 'Standby', value: '--' },
  ])
  return (
    <TableFrame
      title={text(widget.config.title, 'Machine Status')}
      columns={['Machine', 'Status', 'Value']}
      rows={rows}
      config={widget.config}
    />
  )
}

export function RealtimeTrendWidget({ widget }: WidgetComponentProps) {
  const color = text(widget.config.color, '#2563eb')
  const title = text(widget.config.title, 'Production Trend')
  const hasCustomTextColor = typeof widget.config.textColor === 'string'
  const hasCustomSecondary = typeof widget.config.secondaryTextColor === 'string'
  const hasCustomGrid = typeof widget.config.gridColor === 'string'

  return (
    <div
      className="flex h-full w-full flex-col rounded-xl p-4 shadow-xs text-slate-800 dark:text-slate-100"
      style={{ color: hasCustomTextColor ? text(widget.config.textColor) : undefined }}
    >
      <div className="mb-3 flex items-center justify-between">
        <strong>{title}</strong>
        <span
          className="text-[10px] text-slate-500 dark:text-slate-400"
          style={{ color: hasCustomSecondary ? text(widget.config.secondaryTextColor) : undefined }}
        >
          Last 1 Hour
        </span>
      </div>
      <svg viewBox="0 0 400 140" className="min-h-0 flex-1">
        <g
          stroke={hasCustomGrid ? text(widget.config.gridColor) : 'currentColor'}
          className={hasCustomGrid ? '' : 'text-slate-200 dark:text-slate-800'}
          strokeWidth="1"
        >
          {[20, 50, 80, 110].map((y) => (
            <line key={y} x1="0" x2="400" y1={y} y2={y} />
          ))}
        </g>
        <polyline
          points="0,98 35,90 70,94 105,72 140,82 175,60 210,70 245,44 280,55 315,38 350,48 400,32"
          fill="none"
          stroke={color}
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

function TableFrame({
  title,
  columns,
  rows,
  alarm = false,
  config,
}: {
  title: string
  columns: string[]
  rows: Row[]
  alarm?: boolean
  config: Record<string, unknown>
}) {
  const hasCustomHeaderBg = typeof config.headerBackground === 'string'
  const hasCustomHeaderColor = typeof config.headerColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  return (
    <div
      className="h-full w-full overflow-hidden rounded-xl p-4 shadow-xs text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div
        className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"
        style={{ color: hasCustomTitleColor ? text(config.titleColor) : undefined }}
      >
        {alarm && <TriangleAlert size={16} color={text(config.iconColor, '#f59e0b')} />}
        {title}
      </div>
      <table className="w-full table-fixed text-left text-[11px]">
        <thead>
          <tr
            className={hasCustomHeaderBg ? '' : 'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-400'}
            style={{
              background: hasCustomHeaderBg ? text(config.headerBackground) : undefined,
              color: hasCustomHeaderColor ? text(config.headerColor) : undefined,
            }}
          >
            {columns.map((column) => (
              <th key={column} className="px-2 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={index}
              className={`border-t ${hasCustomDivider ? '' : 'border-slate-200 dark:border-slate-800/80'}`}
              style={{ borderColor: hasCustomDivider ? text(config.dividerColor) : undefined }}
            >
              {columns.map((column) => (
                <td key={column} className="truncate px-2 py-2">
                  {formatCell(row[column.toLowerCase()])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
