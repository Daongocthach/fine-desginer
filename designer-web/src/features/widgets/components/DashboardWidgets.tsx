import { Activity, BarChart3, Bell, Box, Clock3, Factory, Gauge, Settings, TriangleAlert, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { widgetNumber as number, widgetText as text } from './widget-values'

const icons: Record<string, LucideIcon> = {
  activity: Activity,
  chart: BarChart3,
  bell: Bell,
  box: Box,
  clock: Clock3,
  factory: Factory,
  gauge: Gauge,
  settings: Settings,
  alert: TriangleAlert,
  energy: Zap,
}

const iconNameSet = new Set<string>(iconNames)

export function NumericValueWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const numericValue = value ?? config.value ?? 0
  const decimals = typeof config.decimals === 'number' ? config.decimals : 0
  const formatted =
    typeof numericValue === 'number'
      ? numericValue.toLocaleString(undefined, { maximumFractionDigits: decimals })
      : String(numericValue)
  const label = text(config.label, widget.name || 'Value')
  const unit = text(config.unit)
  const trend = text(config.trend)
  const trendPositive = !trend.trim().startsWith('-')
  const Icon = icons[text(config.icon, 'chart')] ?? BarChart3

  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomLabelColor = typeof config.labelColor === 'string'
  const hasCustomIconBg = typeof config.iconBackground === 'string'
  const hasCustomIconColor = typeof config.iconColor === 'string'
  const hasCustomTrendBg = typeof config.trendBackground === 'string'
  const hasCustomTrendColor = typeof config.trendColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center gap-4 overflow-hidden rounded-xl p-4 shadow-xs text-slate-900 dark:text-white"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-600/20 dark:text-blue-400"
        style={{
          background: hasCustomIconBg ? text(config.iconBackground) : undefined,
          color: hasCustomIconColor ? text(config.iconColor) : undefined,
        }}
      >
        <Icon size={25} />
      </div>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-xs font-medium text-slate-500 dark:text-slate-400"
          style={{ color: hasCustomLabelColor ? text(config.labelColor) : undefined }}
        >
          {label}
        </p>
        <p className="truncate text-2xl font-bold tracking-tight">
          {formatted}
          {unit && <span className="ml-1 text-base text-slate-500 dark:text-slate-400">{unit}</span>}
        </p>
        {trend && (
          <span
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              trendPositive
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                : 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
            }`}
            style={{
              background: hasCustomTrendBg ? text(config.trendBackground) : undefined,
              color: hasCustomTrendColor ? text(config.trendColor) : undefined,
            }}
          >
            {trendPositive ? '↑ ' : '↓ '}
            {trend}
          </span>
        )}
      </div>
    </div>
  )
}

export function PanelWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const hasCustomBg = typeof config.background === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  return (
    <div
      className={`h-full w-full overflow-hidden ${
        hasCustomBg ? '' : 'bg-white dark:bg-slate-900/90'
      } ${hasCustomBorder ? '' : 'border border-slate-200 dark:border-slate-800'}`}
      style={{
        background: hasCustomBg ? text(config.background) : undefined,
        border: hasCustomBorder ? `${number(config.borderWidth, 1)}px solid ${text(config.borderColor)}` : undefined,
        borderRadius: number(config.radius, 12),
        boxShadow: config.shadow === false ? 'none' : undefined,
      }}
    >
      {config.title ? (
        <div
          className={`border-b px-4 py-3 text-sm font-semibold ${
            hasCustomTitleColor ? '' : 'text-slate-900 dark:text-white'
          } ${hasCustomDivider ? '' : 'border-slate-100 dark:border-slate-800'}`}
          style={{
            color: hasCustomTitleColor ? text(config.titleColor) : undefined,
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
          }}
        >
          {String(config.title)}
        </div>
      ) : null}
    </div>
  )
}

export function IconWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const requestedIcon = text(config.icon, 'activity')
  const iconName = (iconNameSet.has(requestedIcon) ? requestedIcon : 'activity') as IconName
  return (
    <div
      className="grid h-full w-full place-items-center"
      style={{
        color: text(config.color, '#2563eb'),
        background: text(config.background, 'transparent'),
        borderRadius: number(config.radius, 10),
      }}
    >
      <DynamicIcon
        name={iconName}
        size={Math.max(12, number(config.size, Math.min(widget.width, widget.height) * 0.55))}
        strokeWidth={number(config.strokeWidth, 2)}
        fallback={() => <Activity size={Math.max(12, Math.min(widget.width, widget.height) * 0.55)} />}
      />
    </div>
  )
}

export function ProgressBarWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const current = typeof value === 'number' ? value : number(config.value, 0)
  const percentage = Math.max(0, Math.min(100, ((current - min) / Math.max(1, max - min)) * 100))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTrack = typeof config.trackColor === 'string'

  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-1.5 px-2 text-xs text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div className="flex justify-between">
        <span>{text(config.label, 'Progress')}</span>
        <strong className="font-mono text-slate-900 dark:text-slate-100">
          {current}
          {text(config.unit, '%')}
        </strong>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700/80"
        style={{ background: hasCustomTrack ? text(config.trackColor) : undefined }}
      >
        <div
          className="h-full rounded-full transition-[width]"
          style={{ width: `${percentage}%`, backgroundColor: text(config.color, '#2563eb') }}
        />
      </div>
    </div>
  )
}

export function DateTimeWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const configured = text(config.text)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomIconColor = typeof config.iconColor === 'string'

  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 font-mono text-sm text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <Clock3
        size={16}
        className={hasCustomIconColor ? '' : 'text-slate-500 dark:text-slate-400'}
        style={{ color: hasCustomIconColor ? text(config.iconColor) : undefined }}
      />
      {configured || new Date().toLocaleString()}
    </div>
  )
}
