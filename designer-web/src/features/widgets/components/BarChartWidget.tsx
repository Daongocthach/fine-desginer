import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'

const SAMPLE_CHART_POINTS = [32, 25, 28, 12, 20, 8, 18, 10, 14]

export function BarChartWidget({ widget, value, values }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const color = typeof config.color === 'string' ? config.color : '#2563eb'
  const gridColor = typeof config.gridColor === 'string' ? config.gridColor : 'currentColor'
  const min = typeof config.min === 'number' && Number.isFinite(config.min) ? config.min : 0
  const max = typeof config.max === 'number' && Number.isFinite(config.max) && config.max > min ? config.max : 100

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
  const points = isLive && history.length > 0 ? history : SAMPLE_CHART_POINTS
  const range = max > min ? max - min : 1

  const polylinePoints = points
    .map((val, idx) => {
      const x = points.length > 1 ? (idx / (points.length - 1)) * 100 : 50
      const clamped = Math.min(max, Math.max(min, val))
      const y = 35 - ((clamped - min) / range) * 28 // y in [7, 35]
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <div className="flex h-full w-full items-center justify-center rounded p-2 text-slate-300 dark:text-slate-700">
      <svg viewBox="0 0 100 40" className="h-full w-full" role="img" aria-label={t('widgets.sampleChart')}>
        {[10, 20, 30].map((y) => (
          <line key={y} x1="0" x2="100" y1={y} y2={y} stroke={gridColor} strokeWidth="0.5" />
        ))}
        <polyline
          points={polylinePoints}
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

export const ChartWidget = BarChartWidget
