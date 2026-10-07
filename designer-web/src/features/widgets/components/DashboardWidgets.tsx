import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, BarChart3, Bell, Box, Clock3, Factory, Gauge, Settings, TriangleAlert, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { scadaTintColor, iconSetOf, scadaMaskStyle, scadaSymbol, scadaSymbolUrl } from '../utils/scada-symbols.utils'
import { formatWidgetNumber, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'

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
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const numericValue = value ?? config.value ?? 0
  const decimals = typeof config.decimals === 'number' ? config.decimals : 0
  const formatted =
    typeof numericValue === 'number'
      ? numericValue.toLocaleString(locale, { maximumFractionDigits: decimals })
      : String(numericValue)
  const label = text(config.label, widget.name || t('widgets.fallback.value'))
  const unit = text(config.unit)
  const trend = text(config.trend)
  const trendPositive = !trend.trim().startsWith('-')
  const Icon = icons[text(config.icon, 'chart')] ?? BarChart3

  const hasCustomTextColor = typeof config.textColor === 'string'
  // `color` (bindable) colors the value when no text color is set.
  const valueColor = hasCustomTextColor ? undefined : typeof config.color === 'string' ? config.color : undefined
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
        <p
          className="truncate text-2xl font-bold tracking-tight"
          style={{ fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined, color: valueColor }}
        >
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
      // Custom background, border and shadow are painted once by the widget frame (WidgetRenderer);
      // this layer only adds the theme defaults when they are not set.
      style={{ borderRadius: number(config.radius, 12) }}
    >
      {config.title || config.description ? (
        <div
          className={`border-b px-4 py-3 text-sm font-semibold ${
            hasCustomTitleColor ? '' : 'text-slate-900 dark:text-white'
          } ${hasCustomDivider ? '' : 'border-slate-100 dark:border-slate-800'}`}
          style={{
            color: hasCustomTitleColor ? text(config.titleColor) : undefined,
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
          }}
        >
          {config.title ? String(config.title) : null}
          {config.description ? (
            <p className="mt-0.5 text-xs font-normal opacity-70">{String(config.description)}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function IconWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // The widget frame (WidgetRenderer) paints background, border and radius.
  if (iconSetOf(config) === 'scada') {
    const url = scadaSymbolUrl(config.symbol)
    const symbol = scadaSymbol(config.symbol)
    if (url && symbol?.style === 'pid') {
      return (
        <div
          role="img"
          aria-label={text(config.alt, symbol.title)}
          className="h-full w-full"
          style={scadaMaskStyle(url, scadaTintColor(config.color))}
        />
      )
    }
    return url ? (
      <img
        src={url}
        alt={text(config.alt, symbol?.title ?? '')}
        draggable={false}
        className="pointer-events-none h-full w-full select-none object-contain"
      />
    ) : (
      <div className="grid h-full w-full place-items-center text-[10px] text-muted-foreground">
        {t('widgets.symbolMissing')}
      </div>
    )
  }
  const requestedIcon = text(config.icon, 'activity')
  const iconName = (iconNameSet.has(requestedIcon) ? requestedIcon : 'activity') as IconName
  return (
    <div
      className="flex h-full w-full items-center justify-center p-1"
      style={{ color: text(config.color, '#2563eb') }}
    >
      <DynamicIcon
        name={iconName}
        size="100%"
        className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
        style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
        strokeWidth={number(config.strokeWidth, 2)}
        absoluteStrokeWidth={config.absoluteStrokeWidth === true}
        fallback={() => (
          <Activity
            size="100%"
            className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
            style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
          />
        )}
      />
    </div>
  )
}

export function ProgressBarWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const current = typeof value === 'number' ? value : number(config.value, 0)
  const percentage = Math.max(0, Math.min(100, ((current - min) / Math.max(1, max - min)) * 100))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTrack = typeof config.trackColor === 'string'
  const showValue = config.showValue !== false
  const valueText = `${formatWidgetNumber(current, config.decimals)}${text(config.unit, '%')}`
  const barSize = Math.max(2, number(config.barHeight, 10))
  const barRadius = number(config.barRadius, 999)

  if (config.orientation === 'vertical') {
    return (
      <div
        className="flex h-full w-full flex-col items-center gap-1.5 py-1 text-xs text-slate-700 dark:text-slate-300"
        style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      >
        {showValue && <strong className="font-mono text-slate-900 dark:text-slate-100">{valueText}</strong>}
        <div
          className="relative min-h-0 flex-1 overflow-hidden bg-slate-200 dark:bg-slate-700/80"
          style={{
            width: barSize,
            borderRadius: barRadius,
            background: hasCustomTrack ? text(config.trackColor) : undefined,
          }}
        >
          <div
            className="absolute inset-x-0 bottom-0 transition-[height]"
            style={{
              height: `${percentage}%`,
              borderRadius: barRadius,
              backgroundColor: text(config.color, '#2563eb'),
            }}
          />
        </div>
        <span className="max-w-full truncate">{text(config.label, t('widgets.fallback.progress'))}</span>
      </div>
    )
  }

  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-1.5 px-2 text-xs text-slate-700 dark:text-slate-300"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div className="flex justify-between">
        <span>{text(config.label, t('widgets.fallback.progress'))}</span>
        {showValue && <strong className="font-mono text-slate-900 dark:text-slate-100">{valueText}</strong>}
      </div>
      <div
        className="overflow-hidden bg-slate-200 dark:bg-slate-700/80"
        style={{
          height: barSize,
          borderRadius: barRadius,
          background: hasCustomTrack ? text(config.trackColor) : undefined,
        }}
      >
        <div
          className="h-full transition-[width]"
          style={{ width: `${percentage}%`, borderRadius: barRadius, backgroundColor: text(config.color, '#2563eb') }}
        />
      </div>
    </div>
  )
}

/** Current time in ms, refreshed every second while `enabled`. */
function useNow(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [enabled])
  return now
}

export function DateTimeWidget({ widget }: WidgetComponentProps) {
  const locale = useWidgetLocale()
  const config = widget.config
  const configured = text(config.text)
  // WidgetRenderer is memoized, so parent renders no longer refresh the clock;
  // it ticks on its own and only this widget re-renders.
  const now = useNow(!configured)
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
      {configured || new Date(now).toLocaleString(locale)}
    </div>
  )
}

export function DurationDisplayWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const seconds = Math.max(0, typeof value === 'number' ? value : number(widget.config.value, 0))
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  const formatted = [
    days ? t('widgets.duration.days', { count: days }) : '',
    `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className="flex h-full w-full items-center justify-center font-mono text-sm font-semibold text-slate-800 dark:text-slate-100">
      {formatted}
    </div>
  )
}

export function LinearGaugeWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const current = typeof value === 'number' ? value : number(config.value, min)
  const percentage = Math.max(0, Math.min(100, ((current - min) / Math.max(1, max - min)) * 100))
  const hasCustomTrack = typeof config.trackColor === 'string'
  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-2 px-2 text-xs text-slate-600 dark:text-slate-300"
      style={{ color: typeof config.textColor === 'string' ? config.textColor : undefined }}
    >
      <div className="flex justify-between">
        <span>{text(config.label, t('widgets.fallback.value'))}</span>
        <strong className="font-mono">
          {formatWidgetNumber(current, config.decimals)}
          {text(config.unit)}
        </strong>
      </div>
      <div
        data-testid="linear-gauge-track"
        className={`relative h-4 overflow-hidden rounded-md ${hasCustomTrack ? '' : 'bg-slate-200 dark:bg-slate-700'}`}
        style={{ background: hasCustomTrack ? text(config.trackColor) : undefined }}
      >
        <div className="h-full" style={{ width: `${percentage}%`, background: text(config.color, '#2563eb') }} />
      </div>
      <div className="flex justify-between font-mono text-[10px]">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}

export function QualityDisplayWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const actual = typeof value === 'number' ? value : number(config.value, 0)
  const target = number(config.target, 0)
  const tolerance = Math.max(0, number(config.tolerance, 5))
  const deviation = actual - target
  const good = Math.abs(deviation) <= tolerance
  return (
    <div
      className={`flex h-full w-full items-center justify-between rounded-md border px-3 ${good ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}
    >
      <div>
        <p className="text-xs opacity-75">{text(config.label, t('widgets.fallback.quality'))}</p>
        <p className="text-sm font-semibold">
          {good ? t('widgets.quality.withinTolerance') : t('widgets.quality.outOfTolerance')}
        </p>
      </div>
      <strong className="font-mono text-lg">
        {deviation > 0 ? '+' : ''}
        {deviation.toFixed(number(config.decimals, 1))}
        {text(config.unit)}
      </strong>
    </div>
  )
}
