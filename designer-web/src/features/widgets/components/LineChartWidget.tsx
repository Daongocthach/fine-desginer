import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'

const SAMPLE_TREND_POINTS = [20, 35, 25, 45, 60, 40, 55, 70, 65, 80, 75, 85]

export function LineChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const color = text(config.color, '#2563eb')
  const title = text(config.title, t('widgets.fallback.productionTrend'))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomSecondary = typeof config.secondaryTextColor === 'string'
  const hasCustomGrid = typeof config.gridColor === 'string'

  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100
  const maxPoints =
    typeof config.maxPoints === 'number' && config.maxPoints >= 2 ? Math.min(1000, Math.floor(config.maxPoints)) : 30
  const lineWidth = typeof config.lineWidth === 'number' && config.lineWidth > 0 ? config.lineWidth : 3
  const showGrid = config.showGrid !== false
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
    setHistory((prev) => [...prev, rawValue].slice(-maxPoints))
  }

  const isLive = rawValue !== undefined && Number.isFinite(rawValue)
  const sample = !(isLive && history.length > 0)
  // Sample points only help while designing; runtime never shows made-up data.
  const noData = runtime === true && !isLive
  const points = sample ? SAMPLE_TREND_POINTS : history
  const min = config.autoScale === true ? Math.min(...points) : configMin
  const max = config.autoScale === true ? Math.max(...points) : configMax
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
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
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
          {sample && !noData && <SampleDataBadge className="" />}
          {isLive ? (
            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
              {rawValue}
              {unit ? ` ${unit}` : ''}
            </span>
          ) : noData ? null : (
            <span
              className="text-[10px] text-slate-500 dark:text-slate-400"
              style={{ color: hasCustomSecondary ? text(config.secondaryTextColor) : undefined }}
            >
              {t('widgets.trend.lastHour')}
            </span>
          )}
        </div>
      </div>
      {noData ? (
        <ChartNoData />
      ) : (
        <svg viewBox="0 0 400 140" className="min-h-0 flex-1">
          <g
            stroke={hasCustomGrid ? text(config.gridColor) : 'currentColor'}
            className={hasCustomGrid ? '' : 'text-slate-200 dark:text-slate-800'}
            strokeWidth="1"
          >
            {showGrid && [20, 50, 80, 110].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} />)}
          </g>
          <polyline
            points={polylinePoints}
            fill="none"
            stroke={color}
            strokeWidth={lineWidth}
            vectorEffect="non-scaling-stroke"
          />
          {config.showPoints === true &&
            polylineCoords.map(({ x, y }, idx) => <circle key={idx} cx={x} cy={y} r="2.5" fill={color} />)}
          {isLive && lastCoord && (
            <circle cx={lastCoord.x} cy={lastCoord.y} r="4" fill={color} className="animate-ping opacity-75" />
          )}
          {isLive && lastCoord && <circle cx={lastCoord.x} cy={lastCoord.y} r="3.5" fill={color} />}
        </svg>
      )}
    </div>
  )
}

export const RealtimeTrendWidget = LineChartWidget
