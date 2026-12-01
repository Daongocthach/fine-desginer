import { useId, useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveSvgPaint } from '@/common/utils/color-paint.utils'
import type { WidgetComponentProps } from '../types'
import { ChartNoData } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { chartLegendSettings, normalizeChartSeries, seriesLabel } from '../utils/chart-series.utils'
import { ChartLegend, ChartWithLegend } from './ChartLegend'
import { cn } from '@/utils/cn'
import { formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'

const SAMPLE_PIE_VALUES = [40, 25, 20, 15]

interface SliceData {
  id: string
  name: string
  value: number
  color: string
  percent: number
  startAngle: number
  endAngle: number
}

export function PieChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)

  const isLegacyDonut = widget.type.toUpperCase() === 'DONUT_CHART'
  const allSeries = useMemo(() => normalizeChartSeries(widget), [widget])
  // Slices hidden from the legend by the viewer (preview / runtime only).
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({})
  const seriesConfig = useMemo(
    () => allSeries.map((s) => (hiddenSeries[s.id] ? { ...s, visible: false } : s)),
    [allSeries, hiddenSeries],
  )
  const labels = useMemo(
    () => Object.fromEntries(allSeries.map((s, idx) => [s.id, seriesLabel(s, idx, t, 'slice')])),
    [allSeries, t],
  )
  const legend = chartLegendSettings(config, widget.type, allSeries.length)
  const unit = typeof config.unit === 'string' ? config.unit : ''
  // Pie: `innerRadius` percent (0 = solid pie). Legacy Donut widgets keep `donutHoleSize` (ratio, default 0.6).
  const holeRatio = isLegacyDonut
    ? typeof config.donutHoleSize === 'number' && config.donutHoleSize > 0 && config.donutHoleSize < 1
      ? config.donutHoleSize
      : 0.6
    : typeof config.innerRadius === 'number' && config.innerRadius > 0
      ? Math.min(config.innerRadius, 90) / 100
      : 0
  const isDonut = holeRatio > 0

  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null)

  // Current values
  const currentReadings = useMemo(() => {
    return seriesConfig.map((s, idx) => {
      let val: unknown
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
                  : s.staticValue
      } else {
        val = s.staticValue
      }
      return typeof val === 'number' && Number.isFinite(val) ? val : undefined
    })
  }, [seriesConfig, values, value, config.value])

  const isLive = currentReadings.some((v) => v !== undefined)
  const sample = !isLive
  const noData = seriesConfig.length === 0 || (!sampleAllowed && sample)

  // Compute slice data
  const { slices, total, hasNegative, isAllZero } = useMemo(() => {
    const rawValues =
      sample && sampleAllowed
        ? seriesConfig.map((_, idx) => SAMPLE_PIE_VALUES[idx % SAMPLE_PIE_VALUES.length])
        : currentReadings.map((v) => (v !== undefined ? v : 0))

    const visibleValues = rawValues.filter((_, idx) => seriesConfig[idx].visible !== false)
    const neg = visibleValues.some((v) => v < 0)
    const sum = visibleValues.reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
    const allZero = sum === 0

    if (neg || allZero) {
      return { slices: [], total: sum, hasNegative: neg, isAllZero: allZero }
    }

    let currentAngle = -Math.PI / 2 // Start at top (12 o'clock)
    const calculatedSlices: SliceData[] = []

    seriesConfig.forEach((s, idx) => {
      if (s.visible === false) return
      const val = rawValues[idx]
      if (val <= 0) return

      const sliceAngle = (val / sum) * 2 * Math.PI
      const startAngle = currentAngle
      const endAngle = currentAngle + sliceAngle
      currentAngle = endAngle

      calculatedSlices.push({
        id: s.id,
        name: labels[s.id],
        value: val,
        color: s.color,
        percent: (val / sum) * 100,
        startAngle,
        endAngle,
      })
    })

    return { slices: calculatedSlices, total: sum, hasNegative: neg, isAllZero: allZero }
  }, [sample, sampleAllowed, seriesConfig, currentReadings, labels])

  const svgUid = `pie${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const hoveredSlice = slices.find((slice) => slice.id === hoveredSliceId)
  const slicePaints = useMemo(
    () => Object.fromEntries(slices.map((slice, idx) => [slice.id, resolveSvgPaint(slice.color, `${svgUid}-s${idx}`)])),
    [slices, svgUid],
  )
  const sliceDefs = Object.values(slicePaints)
    .map((entry) => entry.defs)
    .filter(Boolean)

  if (noData) return <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />

  const size = 160
  const center = size / 2
  const outerR = center - 8
  const r = outerR
  const innerR = isDonut ? outerR * holeRatio : 0

  return (
    <div className="relative flex h-full w-full flex-col text-hmi-text select-none">
      <ChartWithLegend
        settings={legend}
        legend={
          <ChartLegend
            mode={runtime ? 'toggle' : 'design'}
            settings={legend}
            onToggle={(id) => setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }))}
            onHover={setHoveredSliceId}
            highlightedId={hoveredSliceId}
            items={allSeries.map((s) => {
              const slice = slices.find((item) => item.id === s.id)
              return {
                id: s.id,
                label: labels[s.id],
                color: s.color,
                hidden: hiddenSeries[s.id] || s.visible === false,
                value: slice ? `${formatWidgetNumber(slice.value)} (${slice.percent.toFixed(0)}%)` : undefined,
              }
            })}
          />
        }
      >
        {hasNegative ? (
          <ChartNoData message={t('widgets.pieNegativeError', 'Dữ liệu biểu đồ tròn không được âm')} />
        ) : isAllZero ? (
          <ChartNoData message={t('widgets.pieZeroTotal', 'Tổng giá trị bằng 0')} />
        ) : (
          <div className="relative flex h-full min-h-0 min-w-0 flex-1 items-center justify-center">
            <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full overflow-visible">
              {sliceDefs.length > 0 && <defs>{sliceDefs}</defs>}
              {slices.map((slice) => {
                const isSingleSlice = slices.length === 1
                const isHovered = hoveredSlice?.id === slice.id
                let pathData: string
                if (isSingleSlice) {
                  if (innerR > 0) {
                    pathData = `M ${center},${center - r} A ${r} ${r} 0 1 0 ${center},${center + r} A ${r} ${r} 0 1 0 ${center},${center - r} M ${center},${center - innerR} A ${innerR} ${innerR} 0 1 1 ${center},${center + innerR} A ${innerR} ${innerR} 0 1 1 ${center},${center - innerR} Z`
                  } else {
                    pathData = `M ${center},${center - r} A ${r} ${r} 0 1 0 ${center},${center + r} A ${r} ${r} 0 1 0 ${center},${center - r} Z`
                  }
                } else {
                  const x1 = center + r * Math.cos(slice.startAngle)
                  const y1 = center + r * Math.sin(slice.startAngle)
                  const x2 = center + r * Math.cos(slice.endAngle)
                  const y2 = center + r * Math.sin(slice.endAngle)
                  const largeArc = slice.endAngle - slice.startAngle > Math.PI ? 1 : 0

                  if (innerR > 0) {
                    const ix1 = center + innerR * Math.cos(slice.endAngle)
                    const iy1 = center + innerR * Math.sin(slice.endAngle)
                    const ix2 = center + innerR * Math.cos(slice.startAngle)
                    const iy2 = center + innerR * Math.sin(slice.startAngle)
                    pathData = `M ${x1},${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2},${y2} L ${ix1},${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2},${iy2} Z`
                  } else {
                    pathData = `M ${center},${center} L ${x1},${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2},${y2} Z`
                  }
                }

                return (
                  <path
                    key={slice.id}
                    d={pathData}
                    fill={slicePaints[slice.id]?.paint ?? slice.color}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className={cn(
                      'cursor-pointer transition-all duration-150',
                      isHovered ? 'opacity-100 drop-shadow-md' : 'hover:opacity-90',
                    )}
                    onMouseEnter={() => setHoveredSliceId(slice.id)}
                    onMouseLeave={() => setHoveredSliceId(null)}
                  >
                    <title>{`${slice.name}: ${formatWidgetNumber(slice.value)} ${unit} (${slice.percent.toFixed(1)}%)`}</title>
                  </path>
                )
              })}
            </svg>

            {isDonut && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-3xs text-hmi-text-muted">
                  {hoveredSlice ? hoveredSlice.name : t('common.total', 'Tổng')}
                </span>
                <span className="font-mono font-bold text-xs">
                  {hoveredSlice
                    ? `${formatWidgetNumber(hoveredSlice.value)}${unit ? ` ${unit}` : ''}`
                    : formatWidgetNumber(total)}
                </span>
                {hoveredSlice && (
                  <span className="font-mono text-3xs text-hmi-accent">{hoveredSlice.percent.toFixed(1)}%</span>
                )}
              </div>
            )}
          </div>
        )}
      </ChartWithLegend>
    </div>
  )
}

export const DonutChartWidget = PieChartWidget
