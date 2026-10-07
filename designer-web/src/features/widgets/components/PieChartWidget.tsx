import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { normalizeChartSeries } from '../utils/chart-series.utils'
import { cn } from '@/utils/cn'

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

  const isDonut = widget.type.toUpperCase() === 'DONUT_CHART'
  const seriesConfig = useMemo(() => normalizeChartSeries(widget), [widget])

  const showHeader = config.showHeader !== false
  const showLegend = config.showLegend !== false
  const title = text(
    config.title,
    isDonut
      ? t('designer.palette.items.DONUT_CHART', 'Biểu đồ vành khuyên')
      : t('designer.palette.items.PIE_CHART', 'Biểu đồ tròn'),
  )
  const unit = typeof config.unit === 'string' ? config.unit : ''
  const holeRatio =
    typeof config.donutHoleSize === 'number' && config.donutHoleSize > 0 && config.donutHoleSize < 1
      ? config.donutHoleSize
      : 0.6

  const [hoveredSlice, setHoveredSlice] = useState<SliceData | null>(null)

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
  const noData = !sampleAllowed && sample

  // Compute slice data
  const { slices, total, hasNegative, isAllZero } = useMemo(() => {
    const rawValues =
      sample && sampleAllowed
        ? seriesConfig.map((_, idx) => SAMPLE_PIE_VALUES[idx % SAMPLE_PIE_VALUES.length])
        : currentReadings.map((v) => (v !== undefined ? v : 0))

    const neg = rawValues.some((v) => v < 0)
    const sum = rawValues.reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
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
        name: s.name,
        value: val,
        color: s.color,
        percent: (val / sum) * 100,
        startAngle,
        endAngle,
      })
    })

    return { slices: calculatedSlices, total: sum, hasNegative: neg, isAllZero: allZero }
  }, [sample, sampleAllowed, seriesConfig, currentReadings])

  if (noData) return <ChartNoData message={t('widgets.noData', 'Chưa có dữ liệu')} />

  const size = 160
  const center = size / 2
  const outerR = center - 8
  const r = outerR
  const innerR = isDonut ? outerR * holeRatio : 0

  return (
    <div className="flex h-full w-full flex-col rounded-xl p-3 shadow-xs text-slate-800 dark:text-slate-100 select-none">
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
          {sample && sampleAllowed && <SampleDataBadge className="" />}
        </div>
      )}

      {hasNegative ? (
        <ChartNoData message={t('widgets.pieNegativeError', 'Dữ liệu biểu đồ tròn không được âm')} />
      ) : isAllZero ? (
        <ChartNoData message={t('widgets.pieZeroTotal', 'Tổng giá trị bằng 0')} />
      ) : (
        <div className="relative min-h-0 flex-1 flex flex-col md:flex-row items-center justify-center gap-3">
          <div className="relative flex items-center justify-center shrink-0">
            <svg viewBox={`0 0 ${size} ${size}`} className="w-36 h-36 overflow-visible">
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
                    fill={slice.color}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className={cn(
                      'cursor-pointer transition-all duration-150',
                      isHovered ? 'opacity-100 drop-shadow-md' : 'hover:opacity-90',
                    )}
                    onMouseEnter={() => setHoveredSlice(slice)}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    <title>{`${slice.name}: ${slice.value} ${unit} (${slice.percent.toFixed(1)}%)`}</title>
                  </path>
                )
              })}
            </svg>

            {isDonut && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[10px] text-muted-foreground">
                  {hoveredSlice ? hoveredSlice.name : t('common.total', 'Tổng')}
                </span>
                <span className="font-mono font-bold text-xs">
                  {hoveredSlice ? `${hoveredSlice.value}${unit ? ` ${unit}` : ''}` : total}
                </span>
                {hoveredSlice && (
                  <span className="font-mono text-[9px] text-primary">{hoveredSlice.percent.toFixed(1)}%</span>
                )}
              </div>
            )}
          </div>

          {showLegend && (
            <div className="flex flex-col gap-1.5 text-xs max-w-[160px] overflow-hidden">
              {slices.map((slice) => (
                <div
                  key={slice.id}
                  className="flex items-center gap-1.5 truncate cursor-pointer hover:opacity-80"
                  onMouseEnter={() => setHoveredSlice(slice)}
                  onMouseLeave={() => setHoveredSlice(null)}
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                  <span className="truncate flex-1">{slice.name}</span>
                  <span className="font-mono font-semibold shrink-0">
                    {slice.value}{' '}
                    <span className="text-muted-foreground text-[10px]">({slice.percent.toFixed(0)}%)</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export const DonutChartWidget = PieChartWidget
