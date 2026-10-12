import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData } from './SampleData'
import { ChartStatusBadge } from './ChartStatusBadge'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { normalizeChartSeries } from '../utils/chart-series.utils'
import { cn } from '@/utils/cn'
import { Button } from '@/common/components/ui/button'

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

  const showLegend = config.showLegend !== false && seriesConfig.length > 1
  const showTimeAxis = config.showTimeAxis !== false
  const showGrid = config.showGrid !== false
  const isArea = widget.type.toUpperCase() === 'AREA_CHART'
  const isStackedArea = isArea && config.areaMode === 'stacked'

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

  // A new tag mapping starts a new history, even if its first value is unchanged.
  const historySource = JSON.stringify([
    widget.id,
    seriesConfig.map((s) => [s.id, s.tagId, s.expression]),
    widget.bindings,
  ])
  const [previousSource, setPreviousSource] = useState(historySource)

  // Check if any reading changed and accumulate history during render
  let hasChanged = false
  for (const s of seriesConfig) {
    if (currentReadings[s.id] !== prevReadings[s.id]) {
      hasChanged = true
      break
    }
  }

  if (historySource !== previousSource) {
    setPreviousSource(historySource)
    setPrevReadings({})
    setHistory([])
  } else if (hasChanged) {
    setPrevReadings(currentReadings)
    setHistory((prev) => [...prev, { t: Date.now(), values: { ...currentReadings } }].slice(-maxPoints))
  }

  const isLive = Object.values(currentReadings).some((v) => v !== undefined && Number.isFinite(v))
  const sample = !isLive && history.length === 0
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample)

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
    return history.slice(-maxPoints)
  }, [sample, sampleAllowed, history, seriesConfig, maxPoints])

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
        let positive = 0
        let negative = 0
        activeSeries.forEach((s) => {
          const v = p.values[s.id]
          if (typeof v === 'number' && Number.isFinite(v)) {
            positive += Math.max(0, v)
            negative += Math.min(0, v)
          }
        })
        allNums.push(negative, positive)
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
    const baselines = renderedPoints.map(() => ({ positive: 0, negative: 0 }))

    return activeSeries.map((s) => {
      const lineWidth = s.lineWidth ?? defaultLineWidth
      const segments: Array<Array<{ x: number; y: number; val: number; baseY: number; index: number }>> = []
      let currentSegment: Array<{ x: number; y: number; val: number; baseY: number; index: number }> = []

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
          let base = 0
          if (isStackedArea) {
            const side = rawVal >= 0 ? 'positive' : 'negative'
            base = baselines[pIdx][side]
            val = base + rawVal
            baselines[pIdx][side] = val
          }
          const y = getY(val)
          currentSegment.push({ x, y, val, baseY: getY(base), index: pIdx })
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
          const bottomCoords = [...seg]
            .reverse()
            .map((pt) => `${pt.x.toFixed(1)},${pt.baseY.toFixed(1)}`)
            .join(' L ')
          return `M ${topCoords} L ${bottomCoords} Z`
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
      className="flex h-full w-full flex-col text-hmi-text select-none"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      {showLegend && (
        <div className="mb-1 flex flex-wrap items-center justify-end gap-3 text-[11px] font-medium">
          {seriesConfig.map((s) => {
            const isHidden = hiddenSeries[s.id] || s.visible === false
            const curVal = currentReadings[s.id]
            return (
              <Button
                key={s.id}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => toggleSeries(s.id)}
                className={cn(
                  'h-auto p-0 flex items-center gap-1.5 cursor-pointer transition-opacity',
                  isHidden && 'opacity-40 line-through',
                )}
                title={isHidden ? t('common.show', 'Hiện') : t('common.hide', 'Ẩn')}
              >
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate max-w-[120px]">{s.name}</span>
                {curVal !== undefined && <span className="font-mono font-bold">({curVal})</span>}
              </Button>
            )
          })}
        </div>
      )}

      {noData ? (
        <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />
      ) : (
        <div className="relative min-h-0 flex-1 flex flex-col">
          <ChartStatusBadge config={config} active={isLive || (sample && sampleAllowed)} />

          {/* Tooltip display */}
          {config.showTooltip !== false && hoveredPoint && (
            <div className="absolute top-1 left-2 z-20 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-white backdrop-blur shadow pointer-events-none">
              <div className="text-[9px] text-hmi-text-muted mb-0.5">
                {new Date(hoveredPoint.t).toLocaleTimeString()}
              </div>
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
              className={hasCustomGrid ? '' : 'text-slate-200 '}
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
                    (series.showPoints ?? config.showPoints ?? renderedPoints.length < 15) || hoveredIndex === pt.index
                  if (!shouldShow) return null
                  return (
                    <circle
                      key={`${series.id}_dot_${segIdx}_${ptIdx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIndex === pt.index ? 3.5 : 2}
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
            <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-hmi-text-muted">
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
