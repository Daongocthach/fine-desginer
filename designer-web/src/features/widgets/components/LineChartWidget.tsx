import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { normalizeChartSeries } from '../utils/chart-series.utils'
import { cn } from '@/utils/cn'

interface SeriesPoint {
  t: number
  values: Record<string, number | undefined>
}

const SAMPLE_TIMESTAMPS = Array.from({ length: 12 }, (_, i) => i * 3000)
const SAMPLE_SERIES_VALUES: number[][] = [
  [20, 35, 25, 45, 60, 40, 55, 70, 65, 80, 75, 85],
  [15, 25, 30, 35, 50, 45, 40, 60, 58, 70, 68, 72],
  [10, 18, 22, 28, 32, 38, 42, 50, 48, 55, 60, 64],
  [5, 12, 15, 20, 25, 30, 35, 40, 45, 48, 50, 52],
]

export function LineChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  // Normalize series configuration
  const seriesConfig = useMemo(() => normalizeChartSeries(widget), [widget])

  const showHeader = config.showHeader !== false
  const showLegend = config.showLegend !== false && seriesConfig.length > 1
  const showTimeAxis = config.showTimeAxis !== false
  const showGrid = config.showGrid !== false
  const isArea = widget.type.toUpperCase() === 'AREA_CHART'
  const isStackedArea = isArea && config.areaMode === 'stacked'

  const title = text(config.title, t('widgets.fallback.productionTrend', 'Xu hướng sản xuất'))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomGrid = typeof config.gridColor === 'string'

  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100
  const maxPoints =
    typeof config.maxPoints === 'number' && config.maxPoints >= 2 ? Math.min(1000, Math.floor(config.maxPoints)) : 30
  const defaultLineWidth = typeof config.lineWidth === 'number' && config.lineWidth > 0 ? config.lineWidth : 2.5
  const unit = typeof config.unit === 'string' ? config.unit : ''

  // Local state for hiding/showing series in preview/runtime
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({})
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  // Collect current live values for each series
  const currentReadings = useMemo(() => {
    const map: Record<string, number | undefined> = {}
    seriesConfig.forEach((s, idx) => {
      let val: unknown = undefined
      if (values && s.id in values) {
        val = values[s.id]
      } else if (idx === 0) {
        val =
          typeof value === 'number'
            ? value
            : typeof values?.value === 'number'
              ? values.value
              : typeof values?.series === 'number'
                ? values.series
                : typeof config.value === 'number'
                  ? config.value
                  : undefined
      } else if (idx === 1 && typeof values?.value2 === 'number') {
        val = values.value2
      }

      if (typeof val === 'number' && Number.isFinite(val)) {
        map[s.id] = val
      } else {
        map[s.id] = undefined
      }
    })
    return map
  }, [seriesConfig, values, value, config.value])

  const [prevReadings, setPrevReadings] = useState<Record<string, number | undefined>>({})
  const [history, setHistory] = useState<SeriesPoint[]>([])

  // Check if any reading changed and accumulate history during render
  let hasChanged = false
  for (const s of seriesConfig) {
    if (currentReadings[s.id] !== prevReadings[s.id]) {
      hasChanged = true
      break
    }
  }

  if (hasChanged) {
    setPrevReadings(currentReadings)
    const hasAnyLive = Object.values(currentReadings).some((v) => v !== undefined)
    if (hasAnyLive) {
      setHistory((prev) => [...prev, { t: Date.now(), values: { ...currentReadings } }].slice(-maxPoints))
    }
  }

  const isLive = Object.values(currentReadings).some((v) => v !== undefined && Number.isFinite(v))
  const sample = !isLive && history.length === 0
  const noData = !sampleAllowed && sample

  // Build points for rendering
  const renderedPoints: SeriesPoint[] = useMemo(() => {
    if (sample && sampleAllowed) {
      return SAMPLE_TIMESTAMPS.map((t, idx) => {
        const pointValues: Record<string, number | undefined> = {}
        seriesConfig.forEach((s, sIdx) => {
          const sampleArr = SAMPLE_SERIES_VALUES[sIdx % SAMPLE_SERIES_VALUES.length]
          pointValues[s.id] = sampleArr[idx]
        })
        return { t, values: pointValues }
      })
    }
    return history
  }, [sample, sampleAllowed, history, seriesConfig])

  // Active series (configured as visible and not hidden by user toggle)
  const activeSeries = useMemo(() => {
    return seriesConfig.filter((s) => s.visible !== false && !hiddenSeries[s.id])
  }, [seriesConfig, hiddenSeries])

  // Calculate min and max
  const { min, max, range } = useMemo(() => {
    if (renderedPoints.length === 0) return { min: configMin, max: configMax, range: configMax - configMin || 1 }

    const allNums: number[] = []
    renderedPoints.forEach((p) => {
      if (isStackedArea) {
        let sum = 0
        activeSeries.forEach((s) => {
          const v = p.values[s.id]
          if (typeof v === 'number' && Number.isFinite(v)) sum += Math.max(0, v)
        })
        allNums.push(sum)
      } else {
        activeSeries.forEach((s) => {
          const v = p.values[s.id]
          if (typeof v === 'number' && Number.isFinite(v)) allNums.push(v)
        })
      }
    })

    if (allNums.length === 0) return { min: configMin, max: configMax, range: configMax - configMin || 1 }

    const calculatedMin = config.autoScale === true ? Math.min(...allNums) : configMin
    const calculatedMax = config.autoScale === true ? Math.max(...allNums) : configMax

    // Handle single point or equal min/max
    const finalMin = calculatedMin === calculatedMax ? calculatedMin - 1 : calculatedMin
    const finalMax = calculatedMin === calculatedMax ? calculatedMax + 1 : calculatedMax
    const r = finalMax - finalMin || 1

    return { min: finalMin, max: finalMax, range: r }
  }, [renderedPoints, config.autoScale, configMin, configMax, activeSeries, isStackedArea])

  const getX = (idx: number, total: number) => {
    if (total <= 1) return 200
    return (idx / (total - 1)) * 400
  }

  // Generate paths for each active series
  const seriesPaths = useMemo(() => {
    if (renderedPoints.length === 0) return []

    const getY = (val: number) => {
      const clamped = Math.min(max, Math.max(min, val))
      return 120 - ((clamped - min) / range) * 90
    }

    // For stacked area, compute baseline accumulation
    const baselines: number[][] = renderedPoints.map(() => [])

    return activeSeries.map((s, sIdx) => {
      const lineWidth = s.lineWidth ?? defaultLineWidth
      const segments: Array<Array<{ x: number; y: number; val: number }>> = []
      let currentSegment: Array<{ x: number; y: number; val: number }> = []

      renderedPoints.forEach((p, pIdx) => {
        const rawVal = p.values[s.id]
        if (rawVal === undefined || !Number.isFinite(rawVal)) {
          if (currentSegment.length > 0) {
            segments.push(currentSegment)
            currentSegment = []
          }
        } else {
          const x = getX(pIdx, renderedPoints.length)
          let val = rawVal
          if (isStackedArea) {
            const prevBase = sIdx > 0 ? baselines[pIdx][sIdx - 1] : 0
            val = prevBase + Math.max(0, rawVal)
            baselines[pIdx][sIdx] = val
          }
          const y = getY(val)
          currentSegment.push({ x, y, val })
        }
      })
      if (currentSegment.length > 0) {
        segments.push(currentSegment)
      }

      const polyline = segments
        .map((seg) => seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '))
        .filter(Boolean)

      // Generate area polygon if area chart
      let areaPaths: string[] = []
      if (isArea) {
        areaPaths = segments.map((seg) => {
          if (seg.length === 0) return ''
          const topCoords = seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' L ')
          const firstX = seg[0].x.toFixed(1)
          const lastX = seg[seg.length - 1].x.toFixed(1)
          const bottomY = getY(Math.max(0, min)).toFixed(1)
          return `M ${firstX},${bottomY} L ${topCoords} L ${lastX},${bottomY} Z`
        })
      }

      return {
        series: s,
        lineWidth,
        segments,
        polyline,
        areaPaths,
      }
    })
  }, [activeSeries, renderedPoints, defaultLineWidth, isArea, isStackedArea, min, max, range])

  const toggleSeries = (id: string) => {
    setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  // Hovered data point for tooltip
  const hoveredPoint = hoveredIndex !== null && renderedPoints[hoveredIndex] ? renderedPoints[hoveredIndex] : null

  return (
    <div
      className="flex h-full w-full flex-col rounded-xl p-3 shadow-xs text-slate-800 dark:text-slate-100 select-none"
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
            {isLive && seriesConfig.length === 1 && currentReadings[seriesConfig[0].id] !== undefined ? (
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                {currentReadings[seriesConfig[0].id]}
                {unit ? ` ${unit}` : ''}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {showLegend && (
        <div className="mb-1 flex flex-wrap items-center justify-end gap-3 text-[11px] font-medium">
          {seriesConfig.map((s) => {
            const isHidden = hiddenSeries[s.id] || s.visible === false
            const curVal = currentReadings[s.id]
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleSeries(s.id)}
                className={cn(
                  'flex items-center gap-1.5 cursor-pointer transition-opacity',
                  isHidden && 'opacity-40 line-through',
                )}
                title={isHidden ? t('common.show', 'Hiện') : t('common.hide', 'Ẩn')}
              >
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate max-w-[120px]">{s.name}</span>
                {curVal !== undefined && <span className="font-mono font-bold">({curVal})</span>}
              </button>
            )
          })}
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

          {/* Tooltip display */}
          {hoveredPoint && (
            <div className="absolute top-1 left-2 z-20 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-white backdrop-blur shadow pointer-events-none">
              <div className="text-[9px] text-slate-400 mb-0.5">{new Date(hoveredPoint.t).toLocaleTimeString()}</div>
              {activeSeries.map((s) => {
                const val = hoveredPoint.values[s.id]
                return (
                  <div key={s.id} className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="text-slate-300">{s.name}:</span>
                    <span className="font-mono font-bold">{val !== undefined ? `${val} ${unit}` : '—'}</span>
                  </div>
                )
              })}
            </div>
          )}

          <svg
            viewBox="0 0 400 130"
            className="min-h-0 flex-1 w-full overflow-visible"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <g
              stroke={hasCustomGrid ? text(config.gridColor) : 'currentColor'}
              className={hasCustomGrid ? '' : 'text-slate-200 dark:text-slate-800'}
              strokeWidth="1"
            >
              {showGrid && [20, 50, 80, 110].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} />)}
            </g>

            {/* Render Area fills if area chart */}
            {isArea &&
              seriesPaths.map(({ series, areaPaths }) =>
                areaPaths.map((d, dIdx) => (
                  <path
                    key={`${series.id}_area_${dIdx}`}
                    d={d}
                    fill={series.color}
                    fillOpacity={0.25}
                    vectorEffect="non-scaling-stroke"
                  />
                )),
              )}

            {/* Render Polylines */}
            {seriesPaths.map(({ series, lineWidth, polyline }) =>
              polyline.map((pts, pIdx) => (
                <polyline
                  key={`${series.id}_line_${pIdx}`}
                  points={pts}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={lineWidth}
                  strokeDasharray={
                    series.lineStyle === 'dashed' ? '5,4' : series.lineStyle === 'dotted' ? '2,2' : undefined
                  }
                  vectorEffect="non-scaling-stroke"
                />
              )),
            )}

            {/* Render Data Points if enabled or hovered */}
            {seriesPaths.map(({ series, segments }) =>
              segments.map((seg, segIdx) =>
                seg.map((pt, ptIdx) => {
                  const shouldShow =
                    series.showPoints || config.showPoints || hoveredIndex === ptIdx || renderedPoints.length < 15
                  if (!shouldShow) return null
                  return (
                    <circle
                      key={`${series.id}_dot_${segIdx}_${ptIdx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIndex === ptIdx ? 3.5 : 2}
                      fill={series.color}
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  )
                }),
              ),
            )}

            {/* Interactive hover columns for tooltip */}
            {renderedPoints.map((_, idx) => {
              const x = getX(idx, renderedPoints.length)
              const width = 400 / Math.max(1, renderedPoints.length)
              return (
                <rect
                  key={idx}
                  x={x - width / 2}
                  y={0}
                  width={width}
                  height={130}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoveredIndex(idx)}
                />
              )
            })}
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
export const AreaChartWidget = LineChartWidget
