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

  return (
    <div
      className="flex h-full w-full items-center gap-4 overflow-hidden rounded-xl p-4 shadow-sm"
      style={{ color: text(config.textColor, '#0f172a') }}
    >
      <div
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl"
        style={{ background: text(config.iconBackground, '#eff6ff'), color: text(config.iconColor, '#2563eb') }}
      >
        <Icon size={25} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium" style={{ color: text(config.labelColor, '#64748b') }}>
          {label}
        </p>
        <p className="truncate text-2xl font-bold tracking-tight">
          {formatted}
          {unit && <span className="ml-1 text-base">{unit}</span>}
        </p>
        {trend && (
          <span
            className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              background: text(config.trendBackground, trendPositive ? '#ecfdf5' : '#fff1f2'),
              color: text(config.trendColor, trendPositive ? '#059669' : '#e11d48'),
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
  return (
    <div
      className="h-full w-full overflow-hidden"
      style={{
        background: text(config.background, '#ffffff'),
        border: `${number(config.borderWidth, 1)}px solid ${text(config.borderColor, '#dbe3ef')}`,
        borderRadius: number(config.radius, 12),
        boxShadow: config.shadow === false ? 'none' : '0 2px 8px rgb(15 23 42 / 0.06)',
      }}
    >
      {config.title ? (
        <div
          className="border-b px-4 py-3 text-sm font-semibold"
          style={{ color: text(config.titleColor, '#0f172a'), borderColor: text(config.dividerColor, '#e2e8f0') }}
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
  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-1.5 px-2 text-xs"
      style={{ color: text(config.textColor, '#334155') }}
    >
      <div className="flex justify-between">
        <span>{text(config.label, 'Progress')}</span>
        <strong>
          {current}
          {text(config.unit, '%')}
        </strong>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full" style={{ background: text(config.trackColor, '#e2e8f0') }}>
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
  return (
    <div
      className="flex h-full w-full items-center justify-center gap-2 font-mono text-sm"
      style={{ color: text(config.textColor, '#334155') }}
    >
      <Clock3 size={16} color={text(config.iconColor, '#334155')} />
      {configured || new Date().toLocaleString()}
    </div>
  )
}
