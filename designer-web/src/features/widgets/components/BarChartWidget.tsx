import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { ChartNoData, SampleDataBadge } from './SampleData'

const SAMPLE_CHART_POINTS = [32, 25, 28, 12, 20, 8, 18, 10, 14]

export function BarChartWidget({ widget, value, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const color = typeof config.color === 'string' ? config.color : '#2563eb'
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const configMin = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const configMax =
    typeof config.max === 'number' && Number.isFinite(config.max) && config.max > configMin ? config.max : 100
  const showGrid = config.showGrid !== false
  const bars = config.chartType === 'bar'

  const rawValue =
    typeof value === 'number'
      ? value
      : typeof values?.value === 'number'
        ? values.value
        : typeof values?.series === 'number'
          ? values.series
          : typeof config.value === 'number'
            ? config.value
            : undefined

  const [prevValue, setPrevValue] = useState<number | undefined>(undefined)
  const [history, setHistory] = useState<number[]>([])

  if (rawValue !== undefined && Number.isFinite(rawValue) && rawValue !== prevValue) {
    setPrevValue(rawValue)
    setHistory((prev) => [...prev, rawValue].slice(-20))
  }

  const isLive = rawValue !== undefined && Number.isFinite(rawValue)
  // Sample points only help while designing; runtime never shows made-up data.
  if (runtime && !isLive) return <ChartNoData />
  const sample = !(isLive && history.length > 0)
  const points = sample ? SAMPLE_CHART_POINTS : history
  // Auto scale fits the Y axis to the points shown.
  const min = config.autoScale === true ? Math.min(...points) : configMin
  const max = config.autoScale === true ? Math.max(...points) : configMax
  const range = max > min ? max - min : 1
  const yOf = (val: number) => 35 - ((Math.min(max, Math.max(min, val)) - min) / range) * 28 // y in [7, 35]

  const polylinePoints = points
    .map((val, idx) => {
      const x = points.length > 1 ? (idx / (points.length - 1)) * 100 : 50
      return `${x.toFixed(1)},${yOf(val).toFixed(1)}`
    })
    .join(' ')

  return (
    <div className="relative flex h-full w-full items-center justify-center rounded p-2 text-slate-300 dark:text-slate-700">
      {sample && <SampleDataBadge />}
      <svg
        viewBox="0 0 100 40"
        className="h-full w-full"
        role="img"
        aria-label={sample ? t('widgets.sampleChart') : t('designer.palette.items.CHART')}
      >
        {showGrid &&
          [10, 20, 30].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke={gridColor} strokeWidth="0.5" />)}
        {bars ? (
          points.map((val, idx) => {
            const slot = 100 / points.length
            const y = yOf(val)
            return (
              <rect
                key={idx}
                x={idx * slot + slot * 0.15}
                y={y}
                width={slot * 0.7}
                height={38 - y}
                fill={color}
                rx="0.6"
              />
            )
          })
        ) : (
          <polyline
            points={polylinePoints}
            fill="none"
            stroke={color}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </div>
  )
}

export const ChartWidget = BarChartWidget
