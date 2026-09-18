import type { WidgetComponentProps } from '../registry/widget-registry'

export default function ChartWidget({ widget }: WidgetComponentProps) {
  const color = typeof widget.config.color === 'string' ? widget.config.color : '#38bdf8'
  return (
    <div className="flex h-full w-full items-center justify-center rounded border border-slate-700 bg-slate-900/60 p-2">
      <svg viewBox="0 0 100 40" className="h-full w-full" role="img" aria-label="Biểu đồ mô phỏng">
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
