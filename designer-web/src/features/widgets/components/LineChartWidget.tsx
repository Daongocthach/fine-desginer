import { useState, useMemo } from 'react'
import { useTagHistory } from '@/features/monitoring/hooks/useMonitoring'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text, formatDisplayValue } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { chartLegendSettings, normalizeChartSeries, seriesLabel } from '../utils/chart-series.utils'
import { ChartLegend, ChartWithLegend } from './ChartLegend'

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

export function LineChartWidget({ widget, value, values, runtime, projectId }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  // Normalize series configuration
  const seriesConfig = useMemo(() => normalizeChartSeries(widget), [widget])

  const legend = chartLegendSettings(config, widget.type, seriesConfig.length)
  const labels = useMemo(
    () => Object.fromEntries(seriesConfig.map((s, idx) => [s.id, seriesLabel(s, idx, t)])),
    [seriesConfig, t],
  )
  const showTimeAxis = config.showTimeAxis !== false
  const showGrid = config.showGrid !== false
  const isArea = widget.type.toUpperCase() === 'AREA_CHART'
  const isStackedArea = isArea && config.areaMode === 'stacked'

  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomGrid = typeof config.gridColor === 'string'

  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100
  // Historian: the last `historyMinutes` are loaded when the chart opens, then live values follow.
  const historyMinutes =
    typeof config.historyMinutes === 'number' && config.historyMinutes > 0 ? Math.min(10_080, config.historyMinutes) : 0
  const maxPoints =
    typeof config.maxPoints === 'number' && config.maxPoints >= 2
      ? Math.min(historyMinutes ? 5000 : 1000, Math.floor(config.maxPoints))
      : historyMinutes
        ? 1000
        : 30
  const defaultLineWidth = typeof config.lineWidth === 'number' && config.lineWidth > 0 ? config.lineWidth : 2.5
  const unit = typeof config.unit === 'string' ? config.unit : ''
  // Value axis (on unless turned off): tick labels on the left, grid lines on the ticks and a chart that fills its box.
  const valueAxis = config.valueAxis !== false
  const valueTicks =
    typeof config.valueTicks === 'number' && config.valueTicks >= 2 ? Math.min(11, Math.floor(config.valueTicks)) : 5
  // With the value axis the time axis gets evenly spaced ticks too.
  const timeTicks =
    typeof config.timeTicks === 'number' && config.timeTicks >= 2
      ? Math.min(13, Math.floor(config.timeTicks))
      : valueAxis
        ? 5
        : 0
  const timeFormat: Intl.DateTimeFormatOptions =
    config.timeFormat === 'HH:mm' ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}
  const formatTime = (ms: number) => new Date(ms).toLocaleTimeString(undefined, timeFormat)
  const axisTitle = typeof config.axisTitle === 'string' ? config.axisTitle : ''
  const plotTop = valueAxis ? 6 : 30
  const plotBottom = valueAxis ? 124 : 120

  // Local state for hiding/showing series in preview/runtime
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({})
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  // Template sample curves end at the last full hour (taken once, so re-renders keep the same axis).
  const [sampleEnd] = useState(() => Math.floor(Date.now() / 3_600_000) * 3_600_000)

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

  const seriesTags = useMemo(
    () =>
      seriesConfig.flatMap((s, idx) => {
        const property = idx === 0 ? ['value', 'series'] : idx === 1 ? ['value2'] : []
        const tagId =
          s.tagId ?? widget.bindings?.find((binding) => binding.property && property.includes(binding.property))?.tagId
        return tagId ? [[s.id, tagId] as const] : []
      }),
    [seriesConfig, widget.bindings],
  )
  const [openedAt] = useState(() => Date.now())
  const historyQuery = useMemo(
    () =>
      runtime && historyMinutes && seriesTags.length
        ? {
            tagIds: [...new Set(seriesTags.map(([, tagId]) => tagId))],
            from: new Date(openedAt - historyMinutes * 60_000).toISOString(),
            to: new Date(openedAt).toISOString(),
            maxPoints,
          }
        : null,
    [historyMinutes, maxPoints, openedAt, runtime, seriesTags],
  )
  const historyResult = useTagHistory(projectId, historyQuery)
  const storedPoints = useMemo<SeriesPoint[]>(() => {
    const series = historyResult.data?.series ?? []
    if (!series.length) return []
    const byTag = new Map(series.map((item) => [item.tagId, item.points]))
    const times = [...new Set(series.flatMap((item) => item.points.map((point) => point.ts)))].sort((a, b) => a - b)
    const last: Record<string, number | undefined> = {}
    const cursor: Record<string, number> = {}
    return times.map((time) => {
      for (const [seriesId, tagId] of seriesTags) {
        const points = byTag.get(tagId) ?? []
        let index = cursor[seriesId] ?? 0
        while (index < points.length && points[index].ts <= time) {
          const point = points[index]
          last[seriesId] = typeof point.value === 'number' ? point.value : undefined
          index++
        }
        cursor[seriesId] = index
      }
      return { t: time, values: { ...last } }
    })
  }, [historyResult.data, seriesTags])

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
  const sample = !isLive && history.length === 0 && storedPoints.length === 0
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample)

  // Build points for rendering
  const renderedPoints: SeriesPoint[] = useMemo(() => {
    if (sample && sampleAllowed) {
      // A template can bring its own illustration (`sampleSeries`, one array per series).
      const custom = Array.isArray(config.sampleSeries)
        ? (config.sampleSeries as unknown[]).filter(
            (row): row is number[] => Array.isArray(row) && row.every((v) => typeof v === 'number'),
          )
        : []
      const source = custom.length ? custom : SAMPLE_SERIES_VALUES
      const count = Math.max(...source.map((row) => row.length))
      const interval =
        typeof config.sampleIntervalMs === 'number' && config.sampleIntervalMs > 0 ? config.sampleIntervalMs : 3000
      const end = custom.length ? sampleEnd : (count - 1) * interval
      return Array.from({ length: count }, (_, idx) => {
        const pointValues: Record<string, number | undefined> = {}
        seriesConfig.forEach((s, sIdx) => {
          const sampleArr = source[sIdx % source.length]
          pointValues[s.id] = sampleArr[idx]
        })
        return {
          t: custom.length ? end - (count - 1 - idx) * interval : (SAMPLE_TIMESTAMPS[idx] ?? idx * interval),
          values: pointValues,
        }
      })
    }
    const firstLive = history[0]?.t ?? Infinity
    return [...storedPoints.filter((point) => point.t < firstLive), ...history].slice(-maxPoints)
  }, [
    sample,
    sampleAllowed,
    history,
    storedPoints,
    seriesConfig,
    maxPoints,
    config.sampleSeries,
    config.sampleIntervalMs,
    sampleEnd,
  ])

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

  const axisTicks = Array.from({ length: valueTicks }, (_, i) => {
    const tickValue = min + (range * i) / (valueTicks - 1)
    return {
      y: plotBottom - ((tickValue - min) / range) * (plotBottom - plotTop),
      label: Number.isInteger(tickValue) ? String(tickValue) : tickValue.toFixed(1),
    }
  })

  const getX = (idx: number, total: number) => {
    if (total <= 1) return 200
    return (idx / (total - 1)) * 400
  }

  // Generate paths for each active series
  const seriesPaths = useMemo(() => {
    if (renderedPoints.length === 0) return []

    const getY = (val: number) => {
      const clamped = Math.min(max, Math.max(min, val))
      return plotBottom - ((clamped - min) / range) * (plotBottom - plotTop)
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
  }, [activeSeries, renderedPoints, defaultLineWidth, isArea, isStackedArea, min, max, range, plotTop, plotBottom])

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
      <ChartWithLegend
        settings={legend}
        legend={
          <ChartLegend
            mode={runtime ? 'toggle' : 'design'}
            settings={legend}
            onToggle={toggleSeries}
            items={seriesConfig.map((s) => ({
              id: s.id,
              label: labels[s.id],
              color: s.color,
              hidden: hiddenSeries[s.id] || s.visible === false,
              value: currentReadings[s.id],
            }))}
          />
        }
      >
        {noData ? (
          <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />
        ) : (
          <div className="relative min-h-0 flex-1 flex flex-col">
            {sample && sampleAllowed && config.sampleSeries !== undefined && <SampleDataBadge />}

            {/* Tooltip display */}
            {config.showTooltip !== false && hoveredPoint && (
              <div className="absolute top-1 left-2 z-20 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-white backdrop-blur shadow pointer-events-none">
                <div className="text-[9px] text-hmi-text-muted mb-0.5">{formatTime(hoveredPoint.t)}</div>
                {activeSeries.map((s) => {
                  const val = hoveredPoint.values[s.id]
                  return (
                    <div key={s.id} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="text-slate-300">{labels[s.id]}:</span>
                      <span className="font-mono font-bold">
                        {val !== undefined ? `${formatDisplayValue(val)} ${unit}` : '—'}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            <div className={valueAxis ? 'flex min-h-0 flex-1 gap-1' : 'contents'}>
              {valueAxis && (
                <div className="relative flex shrink-0 items-stretch">
                  {axisTitle && (
                    <span className="flex w-4 items-center justify-center">
                      <span className="-rotate-90 whitespace-nowrap text-[10px] text-hmi-text-muted">{axisTitle}</span>
                    </span>
                  )}
                  <div className="relative w-7 font-mono text-[10px] text-hmi-text-muted" data-chart-value-axis>
                    {axisTicks.map((tick) => (
                      <span
                        key={tick.y}
                        className="absolute right-0 -translate-y-1/2 tabular-nums"
                        style={{ top: `${(tick.y / 130) * 100}%` }}
                      >
                        {tick.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <svg
                viewBox="0 0 400 130"
                preserveAspectRatio={valueAxis ? 'none' : undefined}
                className="min-h-0 flex-1 w-full overflow-visible"
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {valueAxis && hoveredPoint && hoveredIndex !== null && (
                  <line
                    x1={getX(hoveredIndex, renderedPoints.length)}
                    x2={getX(hoveredIndex, renderedPoints.length)}
                    y1={0}
                    y2={130}
                    stroke="#64748b"
                    strokeDasharray="4,3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <g
                  stroke={hasCustomGrid ? text(config.gridColor) : 'currentColor'}
                  className={hasCustomGrid ? '' : 'text-slate-200 '}
                  strokeWidth="1"
                >
                  {showGrid &&
                    (valueAxis ? axisTicks.map((tick) => tick.y) : [20, 50, 80, 110]).map((y) => (
                      <line key={y} x1="0" x2="400" y1={y} y2={y} vectorEffect="non-scaling-stroke" />
                    ))}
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
                        !valueAxis &&
                        ((series.showPoints ?? config.showPoints ?? renderedPoints.length < 15) ||
                          hoveredIndex === pt.index)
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
            </div>

            {showTimeAxis && renderedPoints.length > 0 && timeTicks > 0 && (
              <div
                className="relative mt-1 h-3.5 font-mono text-[10px] text-hmi-text-muted"
                style={{ marginLeft: valueAxis ? (axisTitle ? 48 : 32) : 0 }}
              >
                {Array.from({ length: timeTicks }, (_, i) => {
                  const ratio = i / (timeTicks - 1)
                  const first = renderedPoints[0].t
                  const last = renderedPoints[renderedPoints.length - 1].t
                  return (
                    <span
                      key={i}
                      className="absolute top-0 whitespace-nowrap"
                      style={{
                        left: `${ratio * 100}%`,
                        transform: i === 0 ? undefined : i === timeTicks - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
                      }}
                    >
                      {formatTime(first + (last - first) * ratio)}
                    </span>
                  )
                })}
              </div>
            )}
            {showTimeAxis && renderedPoints.length > 0 && timeTicks === 0 && (
              <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-hmi-text-muted">
                <span>{formatTime(renderedPoints[0].t)}</span>
                {renderedPoints.length > 2 && (
                  <span>{formatTime(renderedPoints[Math.floor(renderedPoints.length / 2)].t)}</span>
                )}
                <span>{formatTime(renderedPoints[renderedPoints.length - 1].t)}</span>
              </div>
            )}
          </div>
        )}
      </ChartWithLegend>
    </div>
  )
}

export const RealtimeTrendWidget = LineChartWidget
export const AreaChartWidget = LineChartWidget
