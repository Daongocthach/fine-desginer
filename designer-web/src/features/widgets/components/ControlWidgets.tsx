import { ChevronRight, ExternalLink } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { widgetNumber as number, widgetText as text } from './widget-values'

export function SwitchWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  return (
    <div className="flex h-full w-full items-center justify-center gap-2 text-sm text-slate-700">
      <span>{text(config.label, 'Switch')}</span>
      <span className={`relative h-6 w-11 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-300'}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow ${active ? 'left-6' : 'left-1'}`} />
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
      className={`flex h-full w-full items-center justify-center rounded-lg border px-3 text-sm font-semibold ${active ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
    >
      {active ? text(config.textOn, 'On') : text(config.textOff, 'Off')}
    </button>
  )
}

export function NumericInputWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  return (
    <div className="flex h-full w-full items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
      <input
        readOnly
        value={number(config.value, 0)}
        className="min-w-0 flex-1 bg-transparent px-3 text-right font-mono text-slate-900 outline-none"
      />
      <span className="border-l border-slate-200 px-2 text-xs text-slate-500">{text(config.unit)}</span>
    </div>
  )
}

export function SliderWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const value = number(config.value, min)
  return (
    <div className="flex h-full w-full items-center gap-3 px-2 text-xs text-slate-600">
      <input type="range" readOnly min={min} max={max} value={value} className="min-w-0 flex-1 accent-blue-600" />
      <span className="font-mono">{value}</span>
    </div>
  )
}

export function NavigationButtonWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const popup = widget.type.toUpperCase() === 'POPUP_BUTTON'
  return (
    <button
      type="button"
      className="flex h-full w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm"
    >
      <span>{text(config.text, popup ? 'Open popup' : 'Open screen')}</span>
      {popup ? <ExternalLink size={15} /> : <ChevronRight size={15} />}
    </button>
  )
}
