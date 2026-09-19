import { ChevronRight, ExternalLink } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { widgetNumber as number, widgetText as text } from './widget-values'

export function SwitchWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 text-sm"
      style={{ color: text(config.textColor, '#334155') }}
    >
      <span>{text(config.label, 'Switch')}</span>
      <span
        className="relative h-6 w-11 rounded-full"
        style={{ background: text(active ? config.activeColor : config.inactiveColor, active ? '#10b981' : '#cbd5e1') }}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full shadow ${active ? 'left-6' : 'left-1'}`}
          style={{ background: text(config.thumbColor, '#ffffff') }}
        />
      </span>
    </div>
  )
}

export function ToggleButtonWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  return (
    <button
      type="button"
      className="flex h-full w-full items-center justify-center rounded-lg border px-3 text-sm font-semibold"
      style={{
        background: text(active ? config.activeBackground : config.background, active ? '#10b981' : '#ffffff'),
        color: text(active ? config.activeTextColor : config.textColor, active ? '#ffffff' : '#334155'),
        borderColor: text(config.borderColor, active ? '#10b981' : '#cbd5e1'),
      }}
    >
      {active ? text(config.textOn, 'On') : text(config.textOff, 'Off')}
    </button>
  )
}

export function NumericInputWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  return (
    <div
      className="flex h-full w-full items-center overflow-hidden rounded-lg border"
      style={{ borderColor: text(config.borderColor, '#cbd5e1'), color: text(config.textColor, '#0f172a') }}
    >
      <input
        readOnly
        value={number(config.value, 0)}
        className="min-w-0 flex-1 bg-transparent px-3 text-right font-mono text-slate-900 outline-none"
      />
      <span
        className="border-l px-2 text-xs"
        style={{ borderColor: text(config.dividerColor, '#e2e8f0'), color: text(config.unitColor, '#64748b') }}
      >
        {text(config.unit)}
      </span>
    </div>
  )
}

export function SliderWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const value = number(config.value, min)
  return (
    <div
      className="flex h-full w-full items-center gap-3 px-2 text-xs"
      style={{ color: text(config.textColor, '#475569') }}
    >
      <input
        type="range"
        readOnly
        min={min}
        max={max}
        value={value}
        className="min-w-0 flex-1"
        style={{ accentColor: text(config.color, '#2563eb') }}
      />
      <span className="font-mono">{value}</span>
    </div>
  )
}

export function NavigationButtonWidget({ widget, onNavigate }: WidgetComponentProps) {
  const config = widget.config
  const popup = widget.type.toUpperCase() === 'POPUP_BUTTON'
  const targetScreenId = text(config.targetScreenId)
  return (
    <button
      type="button"
      className="flex h-full w-full items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-sm disabled:cursor-default"
      style={{
        color: text(config.textColor, '#334155'),
        borderColor: text(config.borderColor, '#e2e8f0'),
        background: text(config.background, 'transparent'),
      }}
      onClick={() => targetScreenId && onNavigate?.(targetScreenId)}
      disabled={!targetScreenId || !onNavigate}
    >
      <span>{text(config.text, popup ? 'Open popup' : 'Open screen')}</span>
      {config.showIcon === false ? null : popup ? <ExternalLink size={15} /> : <ChevronRight size={15} />}
    </button>
  )
}
