import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData } from './SampleData'
import { ChartStatusBadge } from './ChartStatusBadge'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { chartLegendSettings, normalizeChartSeries, seriesLabel } from '../utils/chart-series.utils'
import { ChartLegend, ChartWithLegend } from './ChartLegend'

const SAMPLE_SCATTER_POINTS: Array<[number, number]> = [
  [10, 20],
  [15, 35],
  [25, 30],
  [30, 45],
  [45, 60],
  [50, 55],
  [65, 75],
  [70, 70],
  [80, 85],
  [90, 95],
]

export function ScatterChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  const allSeries = useMemo(() => normalizeChartSeries(widget), [widget])
  // Series hidden from the legend by the viewer (preview / runtime only).
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({})
  const seriesConfig = useMemo(
    () => allSeries.map((s) => (hiddenSeries[s.id] ? { ...s, visible: false } : s)),
    [allSeries, hiddenSeries],
  )
  const labels = useMemo(
    () => Object.fromEntries(allSeries.map((s, idx) => [s.id, seriesLabel(s, idx, t)])),
    [allSeries, t],
  )
  const legend = chartLegendSettings(config, widget.type, allSeries.length)
  const showGrid = config.showGrid !== false
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const hasCustomTextColor = typeof config.textColor === 'string'

  const [hoveredPointKey, setHoveredPointKey] = useState<{ seriesId: string; index: number } | null>(null)

  // Current readings for X and Y for each series
  const currentReadings = useMemo(() => {
    return seriesConfig.map((s, idx) => {
      let xVal: unknown = undefined
      let yVal: unknown = undefined

      const xProp = `${s.id}_x`
      const yProp = `${s.id}_y`

      if (values && xProp in values) {
        xVal = values[xProp]
      } else if (s.xTagId && values && s.xTagId in values) {
        xVal = values[s.xTagId]
      }

      if (values && yProp in values) {
        yVal = values[yProp]
      } else if (values && s.id in values) {
        yVal = values[s.id]
      } else if (idx === 0) {
        yVal =
          typeof value === 'number'
            ? value
            : typeof values?.value === 'number'
              ? values.value
              : typeof values?.series === 'number'
                ? values.series
                : typeof config.value === 'number'
                  ? config.value
                  : undefined
      }

      const numX = typeof xVal === 'number' && Number.isFinite(xVal) ? xVal : undefined
      const numY = typeof yVal === 'number' && Number.isFinite(yVal) ? yVal : undefined

      return { x: numX, y: numY }
    })
  }, [seriesConfig, values, value, config.value])

  const isLive = currentReadings.some((pt) => pt.x !== undefined && pt.y !== undefined)
  const sample = !isLive
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample)

  // Gather all points per series
  const pointsData = useMemo(() => {
    if (sample && sampleAllowed) {
      return seriesConfig.map((s, sIdx) => ({
        series: s,
        points: SAMPLE_SCATTER_POINTS.map(([x, y]) => ({
          x: x + sIdx * 5,
          y: y + sIdx * 5,
        })),
      }))
    }

    return seriesConfig.map((s, idx) => {
      const reading = currentReadings[idx]
      const points: Array<{ x: number; y: number }> = []
      if (reading.x !== undefined && reading.y !== undefined) {
        points.push({
          x: reading.x,
          y: reading.y,
        })
      }
      return { series: s, points }
    })
  }, [sample, sampleAllowed, seriesConfig, currentReadings])

  const hoveredSeries = pointsData.find(
    (item) => item.series.id === hoveredPointKey?.seriesId && item.series.visible !== false,
  )
  const hoveredReading = hoveredPointKey ? hoveredSeries?.points[hoveredPointKey.index] : undefined
  const hoveredPoint =
    hoveredSeries && hoveredReading
      ? { ...hoveredReading, seriesName: labels[hoveredSeries.series.id], color: hoveredSeries.series.color }
      : null

  // Scale ranges
  const { minX, maxX, minY, maxY } = useMemo(() => {
    const allX: number[] = []
    const allY: number[] = []

    pointsData.forEach((s) => {
      if (s.series.visible === false) return
      s.points.forEach((p) => {
        allX.push(p.x)
        allY.push(p.y)
      })
    })

    const calcMinX = allX.length > 0 ? Math.min(0, ...allX) : 0
    const calcMaxX = allX.length > 0 ? Math.max(100, ...allX) : 100
    const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
    const configMax =
      typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin
        ? config.max
        : configMin + 100
    const calcMinY = config.autoScale === true && allY.length > 0 ? Math.min(0, ...allY) : configMin
    const calcMaxY = config.autoScale === true && allY.length > 0 ? Math.max(0, ...allY) : configMax

    return {
      minX: calcMinX,
      maxX: calcMaxX === calcMinX ? calcMinX + 1 : calcMaxX,
      minY: calcMinY,
      maxY: calcMaxY === calcMinY ? calcMinY + 1 : calcMaxY,
    }
  }, [pointsData, config.min, config.max, config.autoScale])

  const rangeX = maxX - minX || 1
  const rangeY = maxY - minY || 1

  // SVG coordinate mapper: viewBox 0 0 100 40
  const getSvgX = (x: number) => 8 + ((x - minX) / rangeX) * 84
  const getSvgY = (y: number) => 34 - ((Math.min(maxY, Math.max(minY, y)) - minY) / rangeY) * 28

  if (noData) return <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />

  return (
    <div
      className="relative flex h-full w-full flex-col text-hmi-text select-none"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      <ChartStatusBadge config={config} active={isLive || (sample && sampleAllowed)} />

      {config.showTooltip !== false && hoveredPoint && (
        <div className="absolute top-1 left-2 z-20 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-white shadow pointer-events-none">
          <div className="flex items-center gap-1.5 font-medium">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hoveredPoint.color }} />
            <span>{hoveredPoint.seriesName}</span>
          </div>
          <div className="font-mono text-slate-300">
            X: {hoveredPoint.x}, Y: {hoveredPoint.y}
          </div>
        </div>
      )}

      <ChartWithLegend
        settings={legend}
        legend={
          <ChartLegend
            mode={runtime ? 'toggle' : 'design'}
            settings={legend}
            onToggle={(id) => setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }))}
            items={allSeries.map((s, idx) => {
              const reading = currentReadings[idx]
              return {
                id: s.id,
                label: labels[s.id],
                color: s.color,
                hidden: hiddenSeries[s.id] || s.visible === false,
                value: reading?.x !== undefined && reading?.y !== undefined ? `${reading.x}, ${reading.y}` : undefined,
              }
            })}
          />
        }
      >
        <div className="relative min-h-0 flex-1 w-full">
          <svg viewBox="0 0 100 40" className="h-full w-full overflow-visible" role="img">
            {showGrid &&
              [10, 20, 30].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="100"
                  y1={y}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth="0.5"
                  className={gridColor === 'currentColor' ? 'text-slate-200 ' : ''}
                />
              ))}

            {/* Axes */}
            <line
              x1="8"
              x2="92"
              y1="34"
              y2="34"
              stroke="currentColor"
              strokeWidth="0.5"
              className="text-hmi-text-muted"
            />
            <line
              x1="8"
              x2="8"
              y1="6"
              y2="34"
              stroke="currentColor"
              strokeWidth="0.5"
              className="text-hmi-text-muted"
            />

            {/* Points */}
            {pointsData.map(({ series, points }) => {
              if (series.visible === false) return null
              return points.map((p, idx) => {
                const cx = getSvgX(p.x)
                const cy = getSvgY(p.y)
                return (
                  <circle
                    key={`${series.id}_${idx}`}
                    cx={cx}
                    cy={cy}
                    r="1.8"
                    fill={series.color}
                    stroke="#ffffff"
                    strokeWidth="0.5"
                    className="cursor-pointer transition-transform hover:scale-150"
                    onMouseEnter={() =>
                      setHoveredPointKey({
                        seriesId: series.id,
                        index: idx,
                      })
                    }
                    onMouseLeave={() => setHoveredPointKey(null)}
                  >
                    <title>{`${labels[series.id]} (X: ${p.x}, Y: ${p.y})`}</title>
                  </circle>
                )
              })
            })}
          </svg>
        </div>
      </ChartWithLegend>
    </div>
  )
}
