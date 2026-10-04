import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, ExternalLink, Minus, Plus } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'

function optionList(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return []
  return value.flatMap((option) => {
    if (typeof option === 'string' || typeof option === 'number') {
      const normalized = String(option)
      return [{ label: normalized, value: normalized }]
    }
    if (!option || typeof option !== 'object') return []
    const record = option as Record<string, unknown>
    const normalizedValue = String(record.value ?? record.label ?? '')
    return normalizedValue ? [{ label: text(record.label, normalizedValue), value: normalizedValue }] : []
  })
}

export function TextInputWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  return (
    <label className="flex h-full w-full flex-col justify-center gap-1 text-xs text-slate-600 dark:text-slate-300">
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
      <input
        readOnly
        value={String(value ?? config.value ?? '')}
        placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
        className="h-full min-h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    </label>
  )
}

export function SelectWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const selectedLabel = options.find((option) => option.value === selected)?.label ?? selected
  return (
    <div className="flex h-full w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <span className="truncate">{selectedLabel || text(config.placeholder, t('widgets.fallback.select'))}</span>
      <ChevronDown size={16} className="shrink-0 text-slate-400" />
    </div>
  )
}

export function RadioWidget({ widget, value }: WidgetComponentProps) {
  const checked = value === true || widget.config.value === true
  return (
    <div className="flex h-full w-full items-center justify-center">
      <span
        className={`grid h-5 w-5 place-items-center rounded-full border ${checked ? 'border-blue-600' : 'border-slate-400 bg-white dark:bg-slate-900'}`}
      >
        {checked ? <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> : null}
      </span>
    </div>
  )
}

export function RadioGroupWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  return (
    <div className="flex h-full w-full flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700 dark:text-slate-200">
      {options.map((option) => (
        <span key={option.value} className="flex items-center gap-1.5">
          <span
            className={`grid h-4 w-4 place-items-center rounded-full border ${selected === option.value ? 'border-blue-600' : 'border-slate-400'}`}
          >
            {selected === option.value ? <span className="h-2 w-2 rounded-full bg-blue-600" /> : null}
          </span>
          {option.label}
        </span>
      ))}
    </div>
  )
}

export function CheckboxWidget({ widget, value }: WidgetComponentProps) {
  const checked = value === true || widget.config.value === true
  return (
    <div className="flex h-full w-full items-center justify-center">
      <span
        className={`grid h-5 w-5 place-items-center rounded border ${checked ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-400 bg-white dark:bg-slate-900'}`}
      >
        {checked ? '✓' : null}
      </span>
    </div>
  )
}

export function RockerButtonWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const current = typeof value === 'number' ? value : number(config.value, 0)
  return (
    <div className="grid h-full w-full grid-cols-[2.5rem_1fr_2.5rem] overflow-hidden rounded-md border border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <span className="grid place-items-center border-r border-slate-200 dark:border-slate-700">
        <Minus size={16} />
      </span>
      <span className="grid place-items-center font-mono font-semibold">
        {current}
        {text(config.unit)}
      </span>
      <span className="grid place-items-center border-l border-slate-200 dark:border-slate-700">
        <Plus size={16} />
      </span>
    </div>
  )
}

export function SwitchWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const active = config.value === true || config.state === 'on'
  const hasCustomTextColor = typeof config.textColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <span>{text(config.label, t('designer.palette.items.SWITCH'))}</span>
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
  const { t } = useTranslation()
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
      {active ? text(config.textOn, t('widgets.states.on')) : text(config.textOff, t('widgets.states.off'))}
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
  const { t } = useTranslation()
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
      <span>{text(config.text, popup ? t('widgets.fallback.openPopup') : t('widgets.fallback.openScreen'))}</span>
      {config.showIcon === false ? null : popup ? <ExternalLink size={15} /> : <ChevronRight size={15} />}
    </button>
  )
}
