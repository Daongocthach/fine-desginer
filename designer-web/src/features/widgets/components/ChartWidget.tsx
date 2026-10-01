import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'

export function ChartWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const color = typeof widget.config.color === 'string' ? widget.config.color : '#2563eb'
  const gridColor = typeof widget.config.gridColor === 'string' ? widget.config.gridColor : 'currentColor'
  return (
    <div className="flex h-full w-full items-center justify-center rounded p-2 text-slate-300 dark:text-slate-700">
      <svg viewBox="0 0 100 40" className="h-full w-full" role="img" aria-label={t('widgets.sampleChart')}>
        {[10, 20, 30].map((y) => (
          <line key={y} x1="0" x2="100" y1={y} y2={y} stroke={gridColor} strokeWidth="0.5" />
        ))}
        <polyline
          points="0,32 12,25 25,28 38,12 50,20 64,8 76,18 88,10 100,14"
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}
