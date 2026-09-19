import { ChevronRight, ExternalLink } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { widgetNumber as number, widgetText as text } from './widget-values'

export function SwitchWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  const hasCustomTextColor = typeof config.textColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <span>{text(config.label, 'Switch')}</span>
      <span
        className="relative h-6 w-11 rounded-full transition-colors"
        style={{
          background: text(active ? config.activeColor : config.inactiveColor, active ? '#10b981' : '#cbd5e1'),
        }}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full shadow-sm transition-all ${active ? 'left-6' : 'left-1'}`}
          style={{ background: text(config.thumbColor, '#ffffff') }}
        />
      </span>
    </div>
  )
}

export function ToggleButtonWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  const hasCustomBg = typeof (active ? config.activeBackground : config.background) === 'string'
  const hasCustomTextColor = typeof (active ? config.activeTextColor : config.textColor) === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'

  return (
    <button
      type="button"
      className={`flex h-full w-full items-center justify-center rounded-lg border px-3 text-sm font-semibold transition-colors ${
        active
          ? 'bg-emerald-600 border-emerald-600 text-white'
          : 'bg-white border-slate-300 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
      }`}
      style={{
        background: hasCustomBg ? text(active ? config.activeBackground : config.background) : undefined,
        color: hasCustomTextColor ? text(active ? config.activeTextColor : config.textColor) : undefined,
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
      }}
    >
      {active ? text(config.textOn, 'On') : text(config.textOff, 'Off')}
    </button>
  )
}

export function NumericInputWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'
  const hasCustomUnit = typeof config.unitColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
      style={{
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        color: hasCustomTextColor ? text(config.textColor) : undefined,
      }}
    >
      <input
        readOnly
        value={number(config.value, 0)}
        className="min-w-0 flex-1 bg-transparent px-3 text-right font-mono text-slate-900 outline-hidden dark:text-slate-100"
      />
      <span
        className="border-l border-slate-200 px-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400"
        style={{
          borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
          color: hasCustomUnit ? text(config.unitColor) : undefined,
        }}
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
  const hasCustomTextColor = typeof config.textColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center gap-3 px-2 text-xs text-slate-600 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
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
      <span className="font-mono text-slate-900 dark:text-slate-100 font-medium">{value}</span>
    </div>
  )
}

export function NavigationButtonWidget({ widget, onNavigate }: WidgetComponentProps) {
  const config = widget.config
  const popup = widget.type.toUpperCase() === 'POPUP_BUTTON'
  const targetScreenId = text(config.targetScreenId)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomBg = typeof config.background === 'string'

  return (
    <button
      type="button"
      className="flex h-full w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-70 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-750"
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        background: hasCustomBg ? text(config.background) : undefined,
      }}
      onClick={() => targetScreenId && onNavigate?.(targetScreenId)}
      disabled={!targetScreenId || !onNavigate}
    >
      <span>{text(config.text, popup ? 'Open popup' : 'Open screen')}</span>
      {config.showIcon === false ? null : popup ? <ExternalLink size={15} /> : <ChevronRight size={15} />}
    </button>
  )
}
