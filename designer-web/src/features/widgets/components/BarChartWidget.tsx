import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { normalizeChartSeries } from '../utils/chart-series.utils'

const SAMPLE_BAR_POINTS = [32, 25, 28, 12, 20, 8, 18, 10, 14]

export function BarChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  const seriesConfig = useMemo(() => normalizeChartSeries(widget), [widget])

  const orientation = (config.orientation as string) === 'horizontal' ? 'horizontal' : 'vertical'
  const barMode = (config.barMode as string) === 'stacked' ? 'stacked' : 'grouped'
  const isHorizontal = orientation === 'horizontal'
  const isStacked = barMode === 'stacked'
  const showGrid = config.showGrid !== false
  const showHeader = config.showHeader !== false
  const showLegend = config.showLegend !== false && seriesConfig.length > 1
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const title = text(config.title, t('designer.palette.items.CHART', 'Biểu đồ cột'))
  const unit = typeof config.unit === 'string' ? config.unit : ''

  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100

  // In legacy CHART widget without chartType: 'bar', it rendered as a line
  const isLegacyLine = config.chartType !== 'bar' && !config.orientation && seriesConfig.length <= 1

  // Extract readings for each series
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
  const [history, setHistory] = useState<Array<Record<string, number | undefined>>>([])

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
      setHistory((prev) => [...prev, { ...currentReadings }].slice(-20))
    }
  }

  const isLive = Object.values(currentReadings).some((v) => v !== undefined && Number.isFinite(v))
  const sample = !isLive && history.length === 0
  const noData = !sampleAllowed && sample

  // When multiple series exist and we are comparing their latest values:
  // Each category is a series item, OR when single series with historical values.
  const isMultiSeriesInstant = seriesConfig.length > 1

  // Categories and their data points
  const chartData = useMemo(() => {
    if (sample && sampleAllowed) {
      if (isMultiSeriesInstant) {
        return seriesConfig.map((s, idx) => ({
          label: s.name,
          values: { [s.id]: SAMPLE_BAR_POINTS[idx % SAMPLE_BAR_POINTS.length] },
        }))
      }
      return SAMPLE_BAR_POINTS.map((pt, idx) => ({
        label: `${idx + 1}`,
        values: { [seriesConfig[0]?.id || 'series_1']: pt },
      }))
    }

    if (isMultiSeriesInstant) {
      // Comparison of current values across series
      return [
        {
          label: t('designer.inspector.fields.current', 'Hiện tại'),
          values: currentReadings,
        },
      ]
    }

    // Single series time points
    const sId = seriesConfig[0]?.id || 'series_1'
    return history.map((pt, idx) => ({
      label: `${idx + 1}`,
      values: { [sId]: pt[sId] },
    }))
  }, [sample, sampleAllowed, isMultiSeriesInstant, seriesConfig, currentReadings, history, t])

  // Determine scale bounds (handle negative values and 0 baseline)
  const allValues = chartData.flatMap((d) => Object.values(d.values).filter((v): v is number => typeof v === 'number'))
  const rawMin = config.autoScale === true && allValues.length > 0 ? Math.min(0, ...allValues) : Math.min(0, configMin)
  const rawMax = config.autoScale === true && allValues.length > 0 ? Math.max(0, ...allValues) : Math.max(0, configMax)
  const min = rawMin === rawMax ? rawMin - 1 : rawMin
  const max = rawMin === rawMax ? rawMax + 1 : rawMax
  const range = max - min || 1

  // Coordinate mapper:
  // For vertical bars: SVG coords: X in [10, 90], Y in [5, 35] (total height 40)
  const getY = (val: number) => 35 - ((val - min) / range) * 30
  const getX = (val: number) => 10 + ((val - min) / range) * 80
  const zeroY = getY(0)
  const zeroX = getX(0)

  // Legacy single series line fallback
  const singleSeriesColor = seriesConfig[0]?.color || text(config.color, '#2563eb')
  const legacyPolylinePoints = useMemo(() => {
    if (!isLegacyLine) return ''
    const sId = seriesConfig[0]?.id || 'series_1'
    return chartData
      .map((d, idx) => {
        const val = d.values[sId]
        if (val === undefined || !Number.isFinite(val)) return null
        const x = chartData.length > 1 ? (idx / (chartData.length - 1)) * 100 : 50
        const y = 35 - ((val - min) / range) * 30
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .filter(Boolean)
      .join(' ')
  }, [isLegacyLine, chartData, seriesConfig, min, range])

  if (noData) return <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />

  return (
    <div
      className="relative flex h-full w-full flex-col rounded p-2 text-slate-800 dark:text-slate-100 select-none"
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
              <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: s.color }} />
              <span className="truncate max-w-[100px]">{s.name}</span>
              {currentReadings[s.id] !== undefined && (
                <span className="font-mono font-bold">({currentReadings[s.id]})</span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="relative min-h-0 flex-1 w-full">
        <svg
          viewBox="0 0 100 40"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={sample ? t('widgets.sampleChart') : t('designer.palette.items.CHART')}
        >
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

          {/* Zero baseline */}
          {!isHorizontal && (
            <line
              x1="0"
              x2="100"
              y1={zeroY}
              y2={zeroY}
              stroke="currentColor"
              strokeWidth="0.5"
              className="text-slate-400 dark:text-slate-600"
            />
          )}
          {isHorizontal && (
            <line
              x1={zeroX}
              x2={zeroX}
              y1="0"
              y2="40"
              stroke="currentColor"
              strokeWidth="0.5"
              className="text-slate-400 dark:text-slate-600"
            />
          )}

          {/* Legacy line chart fallback */}
          {isLegacyLine ? (
            <polyline
              points={legacyPolylinePoints}
              fill="none"
              stroke={singleSeriesColor}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            // Render Bars
            chartData.map((d, dIdx) => {
              const totalCategories = chartData.length
              const catSlot = 100 / totalCategories

              if (isHorizontal) {
                // Horizontal Bars
                const ySlot = 40 / totalCategories
                const activeSeries = seriesConfig.filter((s) => s.visible !== false)
                const numSeries = activeSeries.length
                const barThickness = isStacked ? ySlot * 0.7 : (ySlot * 0.7) / Math.max(1, numSeries)

                let stackedPositiveX = zeroX
                let stackedNegativeX = zeroX

                return activeSeries.map((s, sIdx) => {
                  const val = d.values[s.id]
                  if (val === undefined || !Number.isFinite(val)) return null

                  const valWidth = ((Math.abs(val) - 0) / range) * 80
                  const y = isStacked ? dIdx * ySlot + ySlot * 0.15 : dIdx * ySlot + ySlot * 0.15 + sIdx * barThickness

                  let x: number
                  if (isStacked) {
                    if (val >= 0) {
                      x = stackedPositiveX
                      stackedPositiveX += valWidth
                    } else {
                      stackedNegativeX -= valWidth
                      x = stackedNegativeX
                    }
                  } else {
                    x = val >= 0 ? zeroX : zeroX - valWidth
                  }

                  return (
                    <rect
                      key={`${s.id}_${dIdx}`}
                      x={x}
                      y={y}
                      width={Math.max(0.5, valWidth)}
                      height={Math.max(1, barThickness - 0.5)}
                      fill={s.color}
                      rx="0.5"
                    >
                      <title>{`${s.name}: ${val} ${unit}`}</title>
                    </rect>
                  )
                })
              }

              // Vertical Bars
              const activeSeries = seriesConfig.filter((s) => s.visible !== false)
              const numSeries = activeSeries.length
              const barWidth = isStacked ? catSlot * 0.7 : (catSlot * 0.7) / Math.max(1, numSeries)

              let stackedPositiveY = zeroY
              let stackedNegativeY = zeroY

              return activeSeries.map((s, sIdx) => {
                const val = d.values[s.id]
                if (val === undefined || !Number.isFinite(val)) return null

                const x = isStacked
                  ? dIdx * catSlot + catSlot * 0.15
                  : dIdx * catSlot + catSlot * 0.15 + sIdx * barWidth

                const valHeight = ((Math.abs(val) - 0) / range) * 30
                let y: number
                if (isStacked) {
                  if (val >= 0) {
                    stackedPositiveY -= valHeight
                    y = stackedPositiveY
                  } else {
                    y = stackedNegativeY
                    stackedNegativeY += valHeight
                  }
                } else {
                  y = val >= 0 ? zeroY - valHeight : zeroY
                }

                return (
                  <rect
                    key={`${s.id}_${dIdx}`}
                    x={x}
                    y={y}
                    width={Math.max(0.5, barWidth - 0.5)}
                    height={Math.max(0.5, valHeight)}
                    fill={s.color}
                    rx="0.6"
                  >
                    <title>{`${s.name}: ${val} ${unit}`}</title>
                  </rect>
                )
              })
            })
          )}
        </svg>
      </div>
    </div>
  )
}

export const ChartWidget = BarChartWidget
