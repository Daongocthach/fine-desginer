import type { WidgetComponentProps } from '../registry/widget-registry'

export default function IndicatorWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const active = Boolean(value ?? config.active ?? (config.state === 'on' || config.state === 'running'))
  const color = active
    ? typeof config.colorOn === 'string'
      ? config.colorOn
      : '#22c55e'
    : typeof config.colorOff === 'string'
      ? config.colorOff
      : '#475569'
  const label = typeof config.label === 'string' ? config.label : 'Status'
  return (
    <div
      className="flex h-full w-full items-center gap-2 px-2"
      style={{ color: typeof config.textColor === 'string' ? config.textColor : color }}
    >
      <span
        className="inline-block rounded-full"
        style={{ width: 14, height: 14, backgroundColor: color, boxShadow: `0 0 10px ${color}` }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  )
}
