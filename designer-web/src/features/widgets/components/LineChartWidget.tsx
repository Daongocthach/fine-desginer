import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'

interface TrendPoint {
  t: number
  v1: number | undefined
  v2: number | undefined
}

const SAMPLE_POINTS_1 = [20, 35, 25, 45, 60, 40, 55, 70, 65, 80, 75, 85]
const SAMPLE_POINTS_2 = [15, 25, 30, 35, 50, 45, 40, 60, 58, 70, 68, 72]

export function LineChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  const linesConfig =
    Array.isArray(config.lines) && config.lines.length > 0
      ? (config.lines as Array<{ label?: string; color?: string }>)
      : null
  const line1Color = linesConfig?.[0]?.color || text(config.color, '#2563eb')
  const line2Color = linesConfig?.[1]?.color || '#16a34a'
  const line1Label = linesConfig?.[0]?.label || t('widgets.trend.series1', 'Lưu lượng vào')
  const line2Label = linesConfig?.[1]?.label || t('widgets.trend.series2', 'Lưu lượng ra')

  const hasTwoLines = linesConfig ? linesConfig.length >= 2 : false
  const showHeader = config.showHeader !== false
  const showLegend = config.showLegend !== false && hasTwoLines
  const showTimeAxis = config.showTimeAxis !== false

  const title = text(config.title, t('widgets.fallback.productionTrend'))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomGrid = typeof config.gridColor === 'string'

  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100
  const maxPoints =
    typeof config.maxPoints === 'number' && config.maxPoints >= 2 ? Math.min(1000, Math.floor(config.maxPoints)) : 30
  const lineWidth = typeof config.lineWidth === 'number' && config.lineWidth > 0 ? config.lineWidth : 2.5
  const showGrid = config.showGrid !== false
  const unit = typeof config.unit === 'string' ? config.unit : ''

  const rawVal1 =
    typeof value === 'number'
      ? value
      : typeof values?.value === 'number'
        ? values.value
        : typeof values?.series === 'number'
          ? values.series
          : typeof config.value === 'number'
            ? config.value
            : undefined

  const rawVal2 = typeof values?.value2 === 'number' ? values.value2 : undefined

  const [history, setHistory] = useState<TrendPoint[]>([])
  const [prevPoint, setPrevPoint] = useState<{ v1?: number; v2?: number }>({})

  if ((rawVal1 !== undefined && rawVal1 !== prevPoint.v1) || (rawVal2 !== undefined && rawVal2 !== prevPoint.v2)) {
    setPrevPoint({ v1: rawVal1, v2: rawVal2 })
    setHistory((prev) => [...prev, { t: Date.now(), v1: rawVal1, v2: rawVal2 }].slice(-maxPoints))
  }

  const isLive =
    (rawVal1 !== undefined && Number.isFinite(rawVal1)) || (rawVal2 !== undefined && Number.isFinite(rawVal2))
  const sample = !isLive && history.length === 0
  const noData = !sampleAllowed && sample
  // Build points for rendering
  const renderedPoints = useMemo(() => {
    if (sample && sampleAllowed) {
      // Use fixed offsets from an arbitrary origin so rendering is pure/idempotent
      return SAMPLE_POINTS_1.map((v1, idx) => ({
        t: idx * 3000,
        v1,
        v2: hasTwoLines ? SAMPLE_POINTS_2[idx] : undefined,
      }))
    }
    return history
  }, [sample, sampleAllowed, history, hasTwoLines])

  const allValues = renderedPoints
    .flatMap((p) => [p.v1, p.v2])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  const min = config.autoScale === true && allValues.length > 0 ? Math.min(...allValues) : configMin
  const max = config.autoScale === true && allValues.length > 0 ? Math.max(...allValues) : configMax
  const range = max > min ? max - min : 1

  const buildPolyline = (key: 'v1' | 'v2') => {
    if (renderedPoints.length === 0) return ''
    return renderedPoints
      .map((p, idx) => {
        const val = p[key]
        if (val === undefined || !Number.isFinite(val)) return null
        const x = renderedPoints.length > 1 ? (idx / (renderedPoints.length - 1)) * 400 : 200
        const clamped = Math.min(max, Math.max(min, val))
        const y = 120 - ((clamped - min) / range) * 90
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .filter(Boolean)
      .join(' ')
  }

  const polyline1 = buildPolyline('v1')
  const polyline2 = hasTwoLines ? buildPolyline('v2') : ''

  return (
    <div
      className="flex h-full w-full flex-col rounded-xl p-3 shadow-xs text-slate-800 dark:text-slate-100"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      {showHeader && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <strong className="truncate text-sm">{title}</strong>
            {isLive && (
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {sample && sampleAllowed && <SampleDataBadge className="" />}
            {isLive ? (
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                {rawVal1}
                {unit ? ` ${unit}` : ''}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {showLegend && (
        <div className="mb-1 flex items-center justify-end gap-3 text-[11px] font-medium">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: line1Color }} />
            <span>{line1Label}</span>
            {rawVal1 !== undefined && <span className="font-mono font-bold">({rawVal1})</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: line2Color }} />
            <span>{line2Label}</span>
            {rawVal2 !== undefined && <span className="font-mono font-bold">({rawVal2})</span>}
          </div>
        </div>
      )}

      {noData ? (
        <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />
      ) : (
        <div className="relative min-h-0 flex-1 flex flex-col">
          {sample && sampleAllowed && !showHeader && (
            <div className="absolute top-1 right-1 z-10">
              <SampleDataBadge />
            </div>
          )}
          <svg viewBox="0 0 400 130" className="min-h-0 flex-1 w-full overflow-visible">
            <g
              stroke={hasCustomGrid ? text(config.gridColor) : 'currentColor'}
              className={hasCustomGrid ? '' : 'text-slate-200 dark:text-slate-800'}
              strokeWidth="1"
            >
              {showGrid && [20, 50, 80, 110].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} />)}
            </g>
            {polyline1 && (
              <polyline
                points={polyline1}
                fill="none"
                stroke={line1Color}
                strokeWidth={lineWidth}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {polyline2 && (
              <polyline
                points={polyline2}
                fill="none"
                stroke={line2Color}
                strokeWidth={lineWidth}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {showTimeAxis && renderedPoints.length > 0 && (
            <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-slate-400">
              <span>{new Date(renderedPoints[0].t).toLocaleTimeString()}</span>
              {renderedPoints.length > 2 && (
                <span>{new Date(renderedPoints[Math.floor(renderedPoints.length / 2)].t).toLocaleTimeString()}</span>
              )}
              <span>{new Date(renderedPoints[renderedPoints.length - 1].t).toLocaleTimeString()}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export const RealtimeTrendWidget = LineChartWidget
