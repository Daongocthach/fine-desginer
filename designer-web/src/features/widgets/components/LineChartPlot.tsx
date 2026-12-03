import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { paintToCss, resolveSvgPaint, useSvgPaint } from '@/common/utils/color-paint.utils'
import { formatDisplayValue } from '../utils/widget-values.utils'
import type { normalizeChartSeries } from '../utils/chart-series.utils'
import { selectionWindow, type TrendPoint as SeriesPoint } from '../utils/trend-history.utils'
import type { SeriesPath } from './line-chart.utils'
import { SampleDataBadge } from './SampleData'
import { MIN_SELECTION_WIDTH } from './line-chart.constants'

type ChartSeries = ReturnType<typeof normalizeChartSeries>[number]

export interface LineChartPlotProps {
  config: Record<string, unknown>
  showSampleBadge: boolean
  hoveredPoint: SeriesPoint | null
  hoveredIndex: number | null
  setHoveredIndex: (index: number | null) => void
  formatTime: (ms: number) => string
  activeSeries: ChartSeries[]
  labels: Record<string, string>
  unit: string
  valueAxis: boolean
  axisTitle: string
  axisTicks: Array<{ y: number; label: string }>
  navigator: boolean
  plotX: (event: ReactMouseEvent<SVGSVGElement>) => number
  drag: { start: number; current: number } | null
  setDrag: (drag: { start: number; current: number } | null) => void
  browse: (window: { from: number; to: number }) => void
  timeAtX: (x: number) => number
  svgDefs: ReactNode[]
  getX: (idx: number, total: number) => number
  renderedPoints: SeriesPoint[]
  gridPaint: ReturnType<typeof useSvgPaint>
  hasCustomGrid: boolean
  showGrid: boolean
  isArea: boolean
  seriesPaths: SeriesPath[]
  seriesPaints: Record<string, ReturnType<typeof resolveSvgPaint>>
  showTimeAxis: boolean
  timeTicks: number
  timeStart: number
  timeEnd: number
}

/** Plot area of the line/area chart: tooltip, value axis, SVG curves, hover columns and time axis. */
export function LineChartPlot({
  config,
  showSampleBadge,
  hoveredPoint,
  hoveredIndex,
  setHoveredIndex,
  formatTime,
  activeSeries,
  labels,
  unit,
  valueAxis,
  axisTitle,
  axisTicks,
  navigator,
  plotX,
  drag,
  setDrag,
  browse,
  timeAtX,
  svgDefs,
  getX,
  renderedPoints,
  gridPaint,
  hasCustomGrid,
  showGrid,
  isArea,
  seriesPaths,
  seriesPaints,
  showTimeAxis,
  timeTicks,
  timeStart,
  timeEnd,
}: LineChartPlotProps) {
  return (
    <div className="relative min-h-0 flex-1 flex flex-col">
      {showSampleBadge && <SampleDataBadge />}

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
          <g stroke={gridPaint.paint} className={hasCustomGrid ? '' : 'text-hmi-border-subtle'} strokeWidth="1">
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
                  ((series.showPoints ?? config.showPoints ?? renderedPoints.length < 15) || hoveredIndex === pt.index)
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
  )
}
