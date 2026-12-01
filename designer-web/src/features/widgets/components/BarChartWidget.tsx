import { HMI_COLORS } from '../constants/hmi-colors.constants'
import { useId, useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { paintFallbackColor, resolveSvgPaint, useSvgPaint } from '@/common/utils/color-paint.utils'
import type { WidgetComponentProps } from '../types'
import { widgetText as text, formatDisplayValue } from '../utils/widget-values.utils'
import { ChartNoData } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { chartLegendSettings, normalizeChartSeries, seriesLabel } from '../utils/chart-series.utils'
import { ChartLegend, ChartWithLegend } from './ChartLegend'

const SAMPLE_BAR_POINTS = [32, 25, 28, 12, 20, 8, 18, 10, 14]

export function BarChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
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

  const orientation = (config.orientation as string) === 'horizontal' ? 'horizontal' : 'vertical'
  const barMode = (config.barMode as string) === 'stacked' ? 'stacked' : 'grouped'
  const isHorizontal = orientation === 'horizontal'
  const isStacked = barMode === 'stacked'
  const showGrid = config.showGrid !== false
  const legend = chartLegendSettings(config, widget.type, allSeries.length)
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const hasCustomTextColor = typeof config.textColor === 'string'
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

  if (isLegacyLine && hasChanged) {
    setPrevReadings(currentReadings)
    const hasAnyLive = Object.values(currentReadings).some((v) => v !== undefined)
    if (hasAnyLive) {
      setHistory((prev) => [...prev, { ...currentReadings }].slice(-20))
    }
  }

  const isLive = Object.values(currentReadings).some((v) => v !== undefined && Number.isFinite(v))
  const sample = !isLive && (!isLegacyLine || history.length === 0)
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample)

  // Bars compare the latest tag values; only legacy lines keep time history.
  const chartData = useMemo(() => {
    if (!isLegacyLine) {
      return [
        {
          values:
            sample && sampleAllowed
              ? Object.fromEntries(
                  seriesConfig.map((s, idx) => [s.id, SAMPLE_BAR_POINTS[idx % SAMPLE_BAR_POINTS.length]]),
                )
              : currentReadings,
        },
      ]
    }

    if (sample && sampleAllowed) {
      return SAMPLE_BAR_POINTS.map((pt) => ({
        values: { [seriesConfig[0]?.id || 'series_1']: pt },
      }))
    }

    // Single series time points
    const sId = seriesConfig[0]?.id || 'series_1'
    return history.map((pt, idx) => ({
      label: `${idx + 1}`,
      values: { [sId]: pt[sId] },
    }))
  }, [sample, sampleAllowed, isLegacyLine, seriesConfig, currentReadings, history])

  // Determine scale bounds (handle negative values and 0 baseline)
  const allValues = chartData.flatMap((d) => {
    const visibleValues = seriesConfig
      .filter((s) => s.visible !== false)
      .map((s) => d.values[s.id])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    return isStacked
      ? [
          visibleValues.reduce((sum, v) => sum + Math.min(0, v), 0),
          visibleValues.reduce((sum, v) => sum + Math.max(0, v), 0),
        ]
      : visibleValues
  })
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
  const svgUid = `bar${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const singleSeriesColor = seriesConfig[0]?.color || text(config.color, HMI_COLORS.accent)
  const singleSeriesPaint = useSvgPaint(singleSeriesColor, `${svgUid}-line`, {
    gradientUnits: 'userSpaceOnUse',
    width: 100,
    height: 40,
  })
  const gridPaint = useSvgPaint(gridColor, `${svgUid}-grid`, {
    gradientUnits: 'userSpaceOnUse',
    width: 100,
    height: 40,
  })
  const seriesPaints = useMemo(
    () =>
      Object.fromEntries(
        allSeries.map((s, idx) => [s.id, resolveSvgPaint(s.color, `${svgUid}-s${idx}`)]),
      ),
    [allSeries, svgUid],
  )
  const svgDefs = [
    singleSeriesPaint.defs,
    gridPaint.defs,
    ...Object.values(seriesPaints).map((entry) => entry.defs),
  ].filter(Boolean)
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
      className="relative flex h-full w-full flex-col text-hmi-text select-none"
      style={{
        color: hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      <ChartWithLegend
        settings={legend}
        legend={
          <ChartLegend
            mode={runtime ? 'toggle' : 'design'}
            swatch="square"
            settings={legend}
            onToggle={(id) => setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }))}
            items={allSeries.map((s) => ({
              id: s.id,
              label: labels[s.id],
              color: s.color,
              hidden: hiddenSeries[s.id] || s.visible === false,
              value: currentReadings[s.id],
            }))}
          />
        }
      >
        <div className="relative min-h-0 flex-1 w-full">
          <svg
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
            className="h-full w-full overflow-visible"
            role="img"
            aria-label={sample ? t('widgets.sampleChart') : t('designer.palette.items.CHART')}
          >
            {svgDefs.length > 0 && <defs>{svgDefs}</defs>}
            {showGrid &&
              [10, 20, 30].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="100"
                  y1={y}
                  y2={y}
                  stroke={gridPaint.paint}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                  className={gridColor === 'currentColor' ? 'text-hmi-border-subtle' : ''}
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
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                className="text-hmi-text-muted "
              />
            )}
            {isHorizontal && (
              <line
                x1={zeroX}
                x2={zeroX}
                y1="0"
                y2="40"
                stroke="currentColor"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                className="text-hmi-text-muted "
              />
            )}

            {/* Legacy line chart fallback */}
            {isLegacyLine ? (
              <polyline
                points={legacyPolylinePoints}
                fill="none"
                stroke={singleSeriesPaint.paint}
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
                    const y = isStacked
                      ? dIdx * ySlot + ySlot * 0.15
                      : dIdx * ySlot + ySlot * 0.15 + sIdx * barThickness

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
                        fill={seriesPaints[s.id]?.paint ?? s.color}
                        rx="0.5"
                      >
                        <title>{`${labels[s.id]}: ${formatDisplayValue(val)} ${unit}`}</title>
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
                      <title>{`${labels[s.id]}: ${formatDisplayValue(val)} ${unit}`}</title>
                    </rect>
                  )
                })
              })
            )}
          </svg>
        </div>
      </ChartWithLegend>
    </div>
  )
}

export const ChartWidget = BarChartWidget
