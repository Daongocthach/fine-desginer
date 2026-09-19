import { TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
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
  return (
    <div
      className="flex h-full w-full flex-col rounded-xl p-4 shadow-sm"
      style={{ color: text(widget.config.textColor, '#0f172a') }}
    >
      <div className="mb-3 flex items-center justify-between">
        <strong>{text(widget.config.title, 'Production Trend')}</strong>
        <span className="text-[10px]" style={{ color: text(widget.config.secondaryTextColor, '#64748b') }}>
          Last 1 Hour
        </span>
      </div>
      <svg viewBox="0 0 400 140" className="min-h-0 flex-1">
        <g stroke={text(widget.config.gridColor, '#e2e8f0')} strokeWidth="1">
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
  const headerBackground = text(config.headerBackground, '#f8fafc')
  const headerColor = text(config.headerColor, '#64748b')
  const textColor = text(config.textColor, '#334155')
  const dividerColor = text(config.dividerColor, '#f1f5f9')
  return (
    <div className="h-full w-full overflow-hidden rounded-xl p-4 shadow-sm" style={{ color: textColor }}>
      <div
        className="mb-3 flex items-center gap-2 text-sm font-semibold"
        style={{ color: text(config.titleColor, '#0f172a') }}
      >
        {alarm && <TriangleAlert size={16} color={text(config.iconColor, '#f59e0b')} />}
        {title}
      </div>
      <table className="w-full table-fixed text-left text-[11px]">
        <thead>
          <tr style={{ background: headerBackground, color: headerColor }}>
            {columns.map((column) => (
              <th key={column} className="px-2 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t" style={{ borderColor: dividerColor }}>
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
