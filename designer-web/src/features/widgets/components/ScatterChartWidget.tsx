import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { normalizeChartSeries } from '../utils/chart-series.utils'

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

  const seriesConfig = useMemo(() => normalizeChartSeries(widget), [widget])

  const showHeader = config.showHeader !== false
  const showLegend = config.showLegend !== false && seriesConfig.length > 1
  const showGrid = config.showGrid !== false
  const title = text(config.title, t('designer.palette.items.SCATTER_CHART', 'Biểu đồ phân tán'))
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const unit = typeof config.unit === 'string' ? config.unit : ''

  const [hoveredPoint, setHoveredPoint] = useState<{ seriesName: string; x: number; y: number; color: string } | null>(
    null,
  )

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

  const isLive = currentReadings.some((pt) => pt.y !== undefined)
  const sample = !isLive
  const noData = !sampleAllowed && sample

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
      if (reading.y !== undefined) {
        points.push({
          x: reading.x ?? 0,
          y: reading.y,
        })
      }
      return { series: s, points }
    })
  }, [sample, sampleAllowed, seriesConfig, currentReadings])

  // Scale ranges
  const { minX, maxX, minY, maxY } = useMemo(() => {
    const allX: number[] = []
    const allY: number[] = []

    pointsData.forEach((s) => {
      s.points.forEach((p) => {
        allX.push(p.x)
        allY.push(p.y)
      })
    })

    const calcMinX = allX.length > 0 ? Math.min(0, ...allX) : 0
    const calcMaxX = allX.length > 0 ? Math.max(100, ...allX) : 100
    const calcMinY = allY.length > 0 ? Math.min(0, ...allY) : 0
    const calcMaxY = allY.length > 0 ? Math.max(100, ...allY) : 100

    return {
      minX: calcMinX,
      maxX: calcMaxX === calcMinX ? calcMinX + 1 : calcMaxX,
      minY: calcMinY,
      maxY: calcMaxY === calcMinY ? calcMinY + 1 : calcMaxY,
    }
  }, [pointsData])

  const rangeX = maxX - minX || 1
  const rangeY = maxY - minY || 1

  // SVG coordinate mapper: viewBox 0 0 100 40
  const getSvgX = (x: number) => 8 + ((x - minX) / rangeX) * 84
  const getSvgY = (y: number) => 34 - ((y - minY) / rangeY) * 28

  if (noData) return <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />

  return (
    <div
      className="relative flex h-full w-full flex-col rounded-xl p-3 shadow-xs text-slate-800 dark:text-slate-100 select-none"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      {sample && <SampleDataBadge />}

      {showHeader && (
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <strong className="truncate text-xs font-semibold">{title}</strong>
            {isLive && (
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-1 py-0.2 text-[9px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          {unit && <span className="text-[10px] text-muted-foreground">{unit}</span>}
        </div>
      )}

      {showLegend && (
        <div className="mb-1 flex flex-wrap items-center justify-end gap-2 text-[10px] font-medium">
          {seriesConfig.map((s) => (
            <div key={s.id} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span className="truncate max-w-[100px]">{s.name}</span>
            </div>
          ))}
        </div>
      )}

      {hoveredPoint && (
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
                className={gridColor === 'currentColor' ? 'text-slate-200 dark:text-slate-800' : ''}
              />
            ))}

          {/* Axes */}
          <line x1="8" x2="92" y1="34" y2="34" stroke="currentColor" strokeWidth="0.5" className="text-slate-400" />
          <line x1="8" x2="8" y1="6" y2="34" stroke="currentColor" strokeWidth="0.5" className="text-slate-400" />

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
                    setHoveredPoint({
                      seriesName: series.name,
                      x: p.x,
                      y: p.y,
                      color: series.color,
                    })
                  }
                  onMouseLeave={() => setHoveredPoint(null)}
                >
                  <title>{`${series.name} (X: ${p.x}, Y: ${p.y})`}</title>
                </circle>
              )
            })
          })}
        </svg>
      </div>
    </div>
  )
}
