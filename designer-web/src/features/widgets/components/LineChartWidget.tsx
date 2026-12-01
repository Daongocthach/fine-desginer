import { useCallback, useId, useState, useMemo, type MouseEvent as ReactMouseEvent } from 'react'
import { paintFallbackColor, paintToCss, resolveSvgPaint, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useMonitoringSource, useTagHistory } from '@/features/monitoring/hooks/useMonitoring'
import { useTranslation } from 'react-i18next'
import { downloadTextFile, toCsv } from '@/utils/download.utils'
import type { WidgetComponentProps } from '../types'
import { widgetText as text, formatDisplayValue } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { chartLegendSettings, normalizeChartSeries, seriesLabel } from '../utils/chart-series.utils'
import { ChartLegend, ChartWithLegend } from './ChartLegend'
import {
  TREND_HISTORY_POINTS,
  TREND_RANGE_PRESETS,
  historyCsvRows,
  historyFileName,
  mergeHistorySeries,
  presetWindow,
  selectionWindow,
  shiftWindow,
  trendTimeFormat,
  zoomWindow,
  type TrendPoint as SeriesPoint,
  type TrendWindow,
} from '../utils/trend-history.utils'
import { TrendHistoryToolbar, type TrendPresetKey } from './TrendHistoryToolbar'

/** A drag on the plot narrower than this (viewBox units) is a click, not a range selection. */
const MIN_SELECTION_WIDTH = 4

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
  const isAreaType = widget.type.toUpperCase() === 'AREA_CHART'
  // Line Chart can fill under its lines (`fillArea`); the legacy Area Chart always does.
  const isArea = isAreaType || config.fillArea === true
  const isStackedArea = isAreaType && config.areaMode === 'stacked'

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
  const tagIds = useMemo(() => [...new Set(seriesTags.map(([, tagId]) => tagId))], [seriesTags])
  // History browser: on by default for trends that load history; a browsed range replaces the live view.
  const navigator =
    Boolean(runtime && projectId) &&
    tagIds.length > 0 &&
    (typeof config.historyNavigator === 'boolean' ? config.historyNavigator : historyMinutes > 0)
  const [view, setView] = useState<{ window: TrendWindow; preset: TrendPresetKey | null } | null>(null)
  const browsed = navigator ? (view?.window ?? null) : null
  const [openedAt] = useState(() => Date.now())
  const historyQuery = useMemo(
    () =>
      browsed
        ? {
            tagIds,
            from: new Date(browsed.from).toISOString(),
            to: new Date(browsed.to).toISOString(),
            maxPoints: TREND_HISTORY_POINTS,
          }
        : runtime && historyMinutes && tagIds.length
          ? {
              tagIds,
              from: new Date(openedAt - historyMinutes * 60_000).toISOString(),
              to: new Date(openedAt).toISOString(),
              maxPoints,
            }
          : null,
    [browsed, historyMinutes, maxPoints, openedAt, runtime, tagIds],
  )
  const historyResult = useTagHistory(projectId, historyQuery)
  const historyLoading = Boolean(historyQuery) && !historyResult.data && !historyResult.error
  const storedPoints = useMemo<SeriesPoint[]>(
    () => mergeHistorySeries(historyResult.data, seriesTags),
    [historyResult.data, seriesTags],
  )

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
  const sample = !browsed && !isLive && history.length === 0 && storedPoints.length === 0
  const browsedEmpty = Boolean(browsed) && storedPoints.length === 0
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample) || browsedEmpty

  // Build points for rendering
  const renderedPoints: SeriesPoint[] = useMemo(() => {
    if (browsed) return storedPoints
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
    browsed,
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

  // Live points are evenly spaced; a browsed range places them at their time.
  const timeStart = browsed ? browsed.from : (renderedPoints[0]?.t ?? 0)
  const timeEnd = browsed ? browsed.to : (renderedPoints[renderedPoints.length - 1]?.t ?? 0)
  const getX = useCallback(
    (idx: number, total: number) => {
      if (browsed) return ((renderedPoints[idx].t - browsed.from) / Math.max(1, browsed.to - browsed.from)) * 400
      if (total <= 1) return 200
      return (idx / (total - 1)) * 400
    },
    [browsed, renderedPoints],
  )
  const timeAtX = (x: number) => {
    const ratio = Math.min(1, Math.max(0, x / 400))
    if (browsed || renderedPoints.length < 2) return timeStart + (timeEnd - timeStart) * ratio
    return renderedPoints[Math.round(ratio * (renderedPoints.length - 1))].t
  }
  const timeOptions = trendTimeFormat(timeEnd - timeStart, config.timeFormat === 'HH:mm')
  const formatTime = (ms: number) =>
    'day' in timeOptions
      ? new Date(ms).toLocaleString(undefined, timeOptions)
      : new Date(ms).toLocaleTimeString(undefined, timeOptions)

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
  }, [
    activeSeries,
    renderedPoints,
    getX,
    defaultLineWidth,
    isArea,
    isStackedArea,
    min,
    max,
    range,
    plotTop,
    plotBottom,
  ])

  const toggleSeries = (id: string) => {
    setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const source = useMonitoringSource()
  const [drag, setDrag] = useState<{ start: number; current: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState<string>()

  /** Range on screen: the browsed one, or what the live view shows. */
  const shownWindow = (): TrendWindow => {
    if (browsed) return browsed
    const now = Date.now()
    if (renderedPoints.length >= 2 && !sample) return { from: renderedPoints[0].t, to: now }
    return presetWindow((historyMinutes || 60) * 60_000, now)
  }
  const browse = (window: TrendWindow, preset: TrendPresetKey | null = null) => {
    setExportMessage(undefined)
    setView({ window, preset })
  }

  /** Pointer position in viewBox units (0–400). */
  const plotX = (event: ReactMouseEvent<SVGSVGElement>) => {
    const svg = event.currentTarget
    const matrix = svg.getScreenCTM?.()
    if (matrix) return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x
    const box = svg.getBoundingClientRect()
    return box.width ? ((event.clientX - box.left) / box.width) * 400 : 0
  }

  const exportCsv = async () => {
    if (!source.history || !projectId) return
    const window = shownWindow()
    setExporting(true)
    setExportMessage(undefined)
    try {
      const data = await source.history(projectId, {
        tagIds,
        from: new Date(window.from).toISOString(),
        to: new Date(window.to).toISOString(),
        raw: true,
      })
      const headers = ['time', 'tag', 'value', 'unit', 'quality'].map((key) => t(`widgets.trendHistory.csv.${key}`))
      const title = typeof config.title === 'string' && config.title ? config.title : widget.name || 'trend'
      downloadTextFile(toCsv(headers, historyCsvRows(data)), historyFileName(title, window), 'text/csv')
      if (data.series.some((item) => item.truncated)) setExportMessage(t('widgets.trendHistory.exportTruncated'))
    } catch {
      setExportMessage(t('widgets.trendHistory.exportFailed'))
    } finally {
      setExporting(false)
    }
  }

  // Hovered data point for tooltip
  const hoveredPoint = hoveredIndex !== null && renderedPoints[hoveredIndex] ? renderedPoints[hoveredIndex] : null
  const svgUid = `line${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const gridPaint = useSvgPaint(hasCustomGrid ? text(config.gridColor) : 'currentColor', `${svgUid}-grid`, {
    gradientUnits: 'userSpaceOnUse',
    width: 400,
    height: 130,
  })
  const seriesPaints = useMemo(
    () =>
      Object.fromEntries(
        seriesConfig.map((s, idx) => [
          s.id,
          resolveSvgPaint(s.color, `${svgUid}-s${idx}`, { gradientUnits: 'userSpaceOnUse', width: 400, height: 130 }),
        ]),
      ),
    [seriesConfig, svgUid],
  )
  const svgDefs = [gridPaint.defs, ...Object.values(seriesPaints).map((entry) => entry.defs)].filter(Boolean)

  return (
    <div
      className="flex h-full w-full flex-col text-hmi-text select-none"
      style={{
        color: hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      {navigator && (
        <TrendHistoryToolbar
          window={browsed}
          preset={view?.preset ?? null}
          loading={Boolean(browsed) && historyLoading}
          exporting={exporting}
          message={exportMessage}
          onLive={() => {
            setExportMessage(undefined)
            setView(null)
          }}
          onPreset={(key) => {
            const preset = TREND_RANGE_PRESETS.find((item) => item.key === key)!
            browse(presetWindow(preset.ms, Date.now()), key)
          }}
          onShift={(direction) => browse(shiftWindow(shownWindow(), direction, Date.now()))}
          onZoomOut={() => browse(zoomWindow(shownWindow(), 2, Date.now()))}
          onRange={(window) => browse(window)}
          onExport={() => void exportCsv()}
        />
      )}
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
          <ChartNoData
            message={
              browsedEmpty
                ? historyLoading
                  ? t('widgets.trendHistory.loading')
                  : t('widgets.trendHistory.empty')
                : t('widgets.noData', 'Chưa có dữ liệu')
            }
          />
        ) : (
          <div className="relative min-h-0 flex-1 flex flex-col">
            {sample && sampleAllowed && config.sampleSeries !== undefined && <SampleDataBadge />}

            {/* Tooltip display */}
            {config.showTooltip !== false && hoveredPoint && (
              <div className="absolute top-1 left-2 z-20 rounded bg-hmi-text/90 px-2 py-1 text-3xs text-hmi-surface backdrop-blur shadow pointer-events-none">
                <div className="text-3xs text-hmi-text-muted mb-0.5">{formatTime(hoveredPoint.t)}</div>
                {activeSeries.map((s) => {
                  const val = hoveredPoint.values[s.id]
                  return (
                    <div key={s.id} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={paintToCss(s.color, 'background')} />
                      <span className="text-hmi-border">{labels[s.id]}:</span>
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
                      <span className="-rotate-90 whitespace-nowrap text-3xs text-hmi-text-muted">{axisTitle}</span>
                    </span>
                  )}
                  <div className="relative w-7 font-mono text-3xs text-hmi-text-muted" data-chart-value-axis>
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
                onMouseLeave={() => {
                  setHoveredIndex(null)
                  setDrag(null)
                }}
                onMouseDown={
                  navigator
                    ? (event) => {
                        if (event.button !== 0) return
                        const x = plotX(event)
                        setDrag({ start: x, current: x })
                      }
                    : undefined
                }
                onMouseMove={drag ? (event) => setDrag({ ...drag, current: plotX(event) }) : undefined}
                onMouseUp={
                  drag
                    ? () => {
                        if (Math.abs(drag.current - drag.start) >= MIN_SELECTION_WIDTH)
                          browse(selectionWindow(timeAtX(drag.start), timeAtX(drag.current)))
                        setDrag(null)
                      }
                    : undefined
                }
              >
                {svgDefs.length > 0 && <defs>{svgDefs}</defs>}
                {valueAxis && hoveredPoint && hoveredIndex !== null && (
                  <line
                    x1={getX(hoveredIndex, renderedPoints.length)}
                    x2={getX(hoveredIndex, renderedPoints.length)}
                    y1={0}
                    y2={130}
                    stroke="var(--hmi-text-muted)"
                    strokeDasharray="4,3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <g
                  stroke={gridPaint.paint}
                  className={hasCustomGrid ? '' : 'text-hmi-border-subtle'}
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
                        fill={seriesPaints[series.id]?.paint ?? series.color}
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
                      stroke={seriesPaints[series.id]?.paint ?? series.color}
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
                          fill={seriesPaints[series.id]?.paint ?? series.color}
                          stroke="#ffffff"
                          strokeWidth="1"
                        />
                      )
                    }),
                  ),
                )}

                {/* Interactive hover columns for tooltip: each reaches halfway to its neighbours */}
                {renderedPoints.map((_, idx) => {
                  const total = renderedPoints.length
                  const x = getX(idx, total)
                  const left = idx > 0 ? (getX(idx - 1, total) + x) / 2 : x - 200 / Math.max(1, total)
                  const right = idx < total - 1 ? (x + getX(idx + 1, total)) / 2 : x + 200 / Math.max(1, total)
                  return (
                    <rect
                      key={idx}
                      x={left}
                      y={0}
                      width={Math.max(0, right - left)}
                      height={130}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredIndex(idx)}
                    />
                  )
                })}
                {drag && Math.abs(drag.current - drag.start) >= MIN_SELECTION_WIDTH && (
                  <rect
                    x={Math.min(drag.start, drag.current)}
                    y={0}
                    width={Math.abs(drag.current - drag.start)}
                    height={130}
                    className="pointer-events-none fill-hmi-accent/15 stroke-hmi-accent"
                    vectorEffect="non-scaling-stroke"
                    data-trend-selection
                  />
                )}
              </svg>
            </div>

            {showTimeAxis && renderedPoints.length > 0 && timeTicks > 0 && (
              <div
                className="relative mt-1 h-3.5 font-mono text-3xs text-hmi-text-muted"
                style={{ marginLeft: valueAxis ? (axisTitle ? 48 : 32) : 0 }}
              >
                {Array.from({ length: timeTicks }, (_, i) => {
                  const ratio = i / (timeTicks - 1)
                  const first = timeStart
                  const last = timeEnd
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
              <div className="mt-1 flex items-center justify-between text-3xs font-mono text-hmi-text-muted">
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
