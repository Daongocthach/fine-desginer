import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, ExternalLink, Minus, Plus } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { formatWidgetNumber, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'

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

/** Field styling shared by the input-like widgets (only keys that are set override the theme). */
function fieldStyle(config: Record<string, unknown>): CSSProperties {
  return {
    color: typeof config.textColor === 'string' ? config.textColor : undefined,
    fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
    background: typeof config.background === 'string' ? config.background : undefined,
    borderColor: typeof config.borderColor === 'string' ? config.borderColor : undefined,
    borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
  }
}

export function TextInputWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const padding = typeof config.padding === 'number' ? config.padding : undefined
  return (
    <label className="flex h-full w-full flex-col justify-center gap-1 text-xs text-slate-600 dark:text-slate-300">
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
      <input
        readOnly
        value={String(value ?? config.value ?? '')}
        maxLength={typeof config.maxLength === 'number' && config.maxLength > 0 ? config.maxLength : undefined}
        placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
        className="h-full min-h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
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
    <div
      className="flex h-full w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      style={fieldStyle(config)}
    >
      <span className="truncate">{selectedLabel || text(config.placeholder, t('widgets.fallback.select'))}</span>
      <ChevronDown size={16} className="shrink-0 text-slate-400" />
    </div>
  )
}

function RadioDot({
  checked,
  size,
  active,
  inactive,
}: {
  checked: boolean
  size: number
  active: string
  inactive: string
}) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border bg-white dark:bg-slate-900"
      style={{ width: size, height: size, borderColor: checked ? active : inactive }}
    >
      {checked ? (
        <span className="rounded-full" style={{ width: size / 2, height: size / 2, background: active }} />
      ) : null}
    </span>
  )
}

export function RadioWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  // A radio with options is a radio group (label + value per option).
  if (optionList(config.options).length > 0) return <RadioGroupWidget widget={widget} value={value} />
  const checked = value === true || config.value === true
  return (
    <div className="flex h-full w-full items-center justify-center">
      <RadioDot
        checked={checked}
        size={20}
        active={text(config.activeColor, '#2563eb')}
        inactive={text(config.inactiveColor, '#94a3b8')}
      />
    </div>
  )
}

export function RadioGroupWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const vertical = config.orientation === 'vertical'
  const gap = number(config.gap, 16)
  return (
    <div
      className={`flex h-full w-full text-sm text-slate-700 dark:text-slate-200 ${
        vertical ? 'flex-col justify-center' : 'flex-wrap items-center'
      }`}
      style={{
        gap: vertical ? gap / 2 : `${gap / 2}px ${gap}px`,
        color: typeof config.labelColor === 'string' ? config.labelColor : undefined,
      }}
    >
      {options.map((option) => (
        <span key={option.value} className="flex items-center gap-1.5">
          <RadioDot
            checked={selected === option.value}
            size={16}
            active={text(config.activeColor, '#2563eb')}
            inactive={text(config.inactiveColor, '#94a3b8')}
          />
          {option.label}
        </span>
      ))}
    </div>
  )
}

export function CheckboxWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const checked = value === true || config.value === true
  const size = Math.max(10, number(config.boxSize, 20))
  const checkedColor = text(config.checkedColor, '#2563eb')
  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-200"
      style={{ color: typeof config.labelColor === 'string' ? config.labelColor : undefined }}
    >
      <span
        className="grid shrink-0 place-items-center rounded border bg-white dark:bg-slate-900"
        style={{
          width: size,
          height: size,
          fontSize: size * 0.7,
          borderColor: checked ? checkedColor : text(config.uncheckedColor, '#94a3b8'),
          background: checked ? checkedColor : undefined,
          color: text(config.checkColor, '#ffffff'),
        }}
      >
        {checked ? '✓' : null}
      </span>
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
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

const SWITCH_SIZES = { sm: { width: 34, height: 18 }, md: { width: 44, height: 24 }, lg: { width: 56, height: 30 } }

export function SwitchWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // A bound value wins over the static state.
  const bound =
    value === true || value === 1 || value === 'on'
      ? true
      : value === false || value === 0 || value === 'off'
        ? false
        : undefined
  const active = bound ?? (config.value === true || config.state === 'on')
  const hasCustomTextColor = typeof config.textColor === 'string'
  const size = SWITCH_SIZES[config.size === 'sm' || config.size === 'lg' ? config.size : 'md']
  const thumb = size.height - 8
  const stateLabel = text(active ? config.textOn : config.textOff)

  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <span>{text(config.label, t('designer.palette.items.SWITCH'))}</span>
      <span
        className="relative shrink-0 rounded-full transition-colors"
        style={{
          width: size.width,
          height: size.height,
          background: text(active ? config.activeColor : config.inactiveColor, active ? '#10b981' : '#cbd5e1'),
        }}
      >
        <span
          className="absolute top-1 rounded-full shadow-sm transition-all"
          style={{
            width: thumb,
            height: thumb,
            left: active ? size.width - thumb - 4 : 4,
            background: text(config.thumbColor, '#ffffff'),
          }}
        />
      </span>
      {stateLabel ? <span className="text-xs font-medium">{stateLabel}</span> : null}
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

export function NumericInputWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'
  const hasCustomUnit = typeof config.unitColor === 'string'
  const current = typeof value === 'number' ? value : typeof config.value === 'number' ? config.value : undefined

  return (
    <div
      className="flex h-full w-full items-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
      style={{
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        background: typeof config.background === 'string' ? config.background : undefined,
        borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      <input
        readOnly
        value={current === undefined ? '' : formatWidgetNumber(current, config.decimals)}
        placeholder={text(config.placeholder)}
        className={`min-w-0 flex-1 bg-transparent px-3 text-right font-mono outline-hidden ${
          hasCustomTextColor ? '' : 'text-slate-900 dark:text-slate-100'
        }`}
      />
      {text(config.unit) ? (
        <span
          className="border-l border-slate-200 px-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400"
          style={{
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
            color: hasCustomUnit ? text(config.unitColor) : undefined,
          }}
        >
          {text(config.unit)}
        </span>
      ) : null}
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
