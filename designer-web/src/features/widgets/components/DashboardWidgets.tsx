import { cn } from '@/utils/cn'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, BarChart3, Bell, Box, Clock3, Factory, Gauge, Settings, TriangleAlert, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { scadaTintColor, iconSetOf, scadaMaskStyle, scadaSymbol, scadaSymbolUrl } from '../utils/scada-symbols.utils'
import { formatWidgetNumber, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'
import { svgIconUrl } from '../utils/svg-icon.utils'
import { svgIconPreset } from '../constants/svg-icons.constants'
import { DEFAULT_DATE_TIME_FORMAT, formatDateTime, resolveDisplayDate } from '../utils/date-time-widget.utils'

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

import { WifiOff } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { bindingDataState, formatDurationSeconds, formatLocaleNumber, isStrictData } from '../utils/data-state.utils'
import { matchesRule } from '../utils/binding-values.utils'
import { SampleValueMarker } from './SampleData'

export function NumericValueWidget({ widget, value, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const strict = isStrictData(config)
  const sampleAllowed = useWidgetSampleMode(runtime)

  const dataState = strict ? bindingDataState(widget, 'value', tagSnapshot) : 'good'
  const isBound = dataState !== 'unbound'
  const hasLiveReading = dataState === 'good' || dataState === 'uncertain'

  let rawValue: unknown
  let isSample = false

  if (strict) {
    if (hasLiveReading && value !== undefined) {
      rawValue = value
    } else if (!isBound && sampleAllowed && config.sampleValue !== undefined && config.sampleValue !== '') {
      rawValue = config.sampleValue
      isSample = true
    } else {
      rawValue = undefined
    }
  } else {
    rawValue = value ?? config.value ?? 0
  }

  const decimals = typeof config.decimals === 'number' ? config.decimals : 0
  const format = typeof config.format === 'string' ? config.format : 'number'

  // Apply valueMap if present
  let mappedLabel: string | undefined
  let mappedColor: string | undefined
  let mappedBg: string | undefined

  if (rawValue !== undefined && Array.isArray(config.valueMap)) {
    for (const rule of config.valueMap as Array<{
      value: unknown
      label?: string
      color?: string
      background?: string
    }>) {
      const matchVal =
        typeof rule.value === 'number' || typeof rule.value === 'string' || typeof rule.value === 'boolean'
          ? rule.value
          : String(rule.value ?? '')
      if (matchesRule(rawValue, { op: '==', value: matchVal, result: '' })) {
        if (rule.label) mappedLabel = rule.label
        if (rule.color) mappedColor = rule.color
        if (rule.background) mappedBg = rule.background
        break
      }
    }
  }

  let formatted = '—'
  if (rawValue !== undefined) {
    if (mappedLabel) {
      formatted = mappedLabel
    } else if (format === 'duration') {
      const numSec = Number(rawValue)
      formatted = formatDurationSeconds(numSec, t)
    } else if (format === 'text') {
      formatted = String(rawValue)
    } else {
      const numVal = Number(rawValue)
      if (Number.isFinite(numVal)) {
        formatted = formatLocaleNumber(numVal, decimals, locale)
      } else {
        formatted = String(rawValue)
      }
    }
  }

  const label = text(config.label, widget.name || t('widgets.fallback.value'))
  const unit = text(config.unit)
  const code = text(config.code)
  const layout = typeof config.layout === 'string' ? config.layout : 'card'

  const iconKey = text(config.icon, 'chart')
  const IconComponent =
    iconKey && iconNameSet.has(iconKey as IconName) ? (
      <DynamicIcon name={iconKey as IconName} size={20} />
    ) : icons[iconKey] ? (
      (() => {
        const C = icons[iconKey]!
        return <C size={20} />
      })()
    ) : null

  // Status & colors
  const status = config.status
  const isAlarm = status === 'alarm'
  const isWarning = status === 'warning' || status === 'warn' || dataState === 'uncertain'
  const isBad = dataState === 'bad'

  const warningColor = text(config.warningColor, '#f59e0b')
  const alarmColor = text(config.alarmColor, '#dc2626')
  const badColor = text(config.badColor, '#94a3b8')

  const statusColor = isAlarm ? alarmColor : isWarning ? warningColor : undefined
  const hasCustomTextColor = typeof config.textColor === 'string'
  const valueColor =
    mappedColor ||
    statusColor ||
    (hasCustomTextColor ? undefined : typeof config.color === 'string' ? config.color : undefined)

  const valueBg = mappedBg || (typeof config.valueBackground === 'string' ? config.valueBackground : undefined)

  // 1. INLINE layout
  if (layout === 'inline') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono font-bold"
        style={{
          color: valueColor || (hasCustomTextColor ? text(config.textColor) : undefined),
          fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
        }}
      >
        {isBad && <WifiOff size={12} className="text-slate-400" aria-label={t('widgets.dataState.bad')} />}
        <span className={isSample ? 'italic opacity-90' : undefined}>{formatted}</span>
        {unit && <span className="text-[0.8em] font-normal opacity-75">{unit}</span>}
        {isSample && <SampleValueMarker />}
      </span>
    )
  }

  // 2. READOUT layout (e.g. SensorReadout on pipes)
  if (layout === 'readout') {
    return (
      <div
        className="flex h-full w-full flex-col justify-between overflow-hidden rounded-md p-1.5 shadow-xs"
        style={{
          background: valueBg || '#0b2545',
          border: isBad
            ? `1px solid ${badColor}`
            : isAlarm
              ? `1px solid ${alarmColor}`
              : isWarning
                ? `1px solid ${warningColor}`
                : '1px solid rgba(255,255,255,0.15)',
        }}
      >
        <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-300">
          <span className="truncate">{code || label}</span>
          {isBad && <WifiOff size={11} className="text-slate-400" aria-label={t('widgets.dataState.bad')} />}
          {isSample && <SampleValueMarker />}
        </div>
        <div className="flex items-baseline justify-end gap-1 font-mono">
          <span
            className={`text-sm font-bold tracking-tight text-white ${isSample ? 'italic' : ''}`}
            style={{ color: valueColor }}
          >
            {formatted}
          </span>
          {unit && <span className="text-[10px] font-medium text-slate-300">{unit}</span>}
        </div>
      </div>
    )
  }

  // 3. ROW layout (e.g. SystemStatusPanel, DailySummaryPanel rows)
  if (layout === 'row') {
    return (
      <div className="flex h-full w-full items-center justify-between gap-2 overflow-hidden px-2 py-1 text-xs">
        <span
          className="truncate font-medium text-slate-600 dark:text-slate-400"
          style={{ color: typeof config.labelColor === 'string' ? text(config.labelColor) : undefined }}
        >
          {label}
        </span>
        <div
          className="flex items-center gap-1 rounded px-2 py-0.5 font-mono font-semibold"
          style={{
            background: valueBg || 'transparent',
            color: valueColor || (hasCustomTextColor ? text(config.textColor) : undefined),
          }}
        >
          {isBad && <WifiOff size={12} className="text-slate-400" aria-label={t('widgets.dataState.bad')} />}
          <span className={isSample ? 'italic' : undefined}>{formatted}</span>
          {unit && <span className="text-[10px] font-normal opacity-75">{unit}</span>}
          {isSample && <SampleValueMarker />}
        </div>
      </div>
    )
  }

  // 4. METRIC layout (e.g. MetricCard)
  if (layout === 'metric') {
    return (
      <div
        className="flex h-full w-full flex-col justify-between overflow-hidden rounded-xl bg-white p-3.5 shadow-xs dark:bg-slate-900 text-slate-900 dark:text-white"
        style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      >
        <div className="flex items-center justify-between">
          <span
            className="truncate text-xs font-medium text-slate-500 dark:text-slate-400"
            style={{ color: typeof config.labelColor === 'string' ? text(config.labelColor) : undefined }}
          >
            {label}
          </span>
          <div className="flex items-center gap-1.5">
            {isBad && <WifiOff size={13} className="text-slate-400" aria-label={t('widgets.dataState.bad')} />}
            {isSample && <SampleValueMarker />}
            {IconComponent && (
              <div
                className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-600/20 dark:text-blue-400"
                style={{
                  background: typeof config.iconBackground === 'string' ? text(config.iconBackground) : undefined,
                  color: typeof config.iconColor === 'string' ? text(config.iconColor) : undefined,
                }}
              >
                {IconComponent}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-baseline gap-1.5 font-mono">
          <span
            className={`truncate text-2xl font-bold tracking-tight ${isSample ? 'italic opacity-90' : ''}`}
            style={{ fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined, color: valueColor }}
          >
            {formatted}
          </span>
          {unit && <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{unit}</span>}
        </div>
      </div>
    )
  }

  // 5. Default CARD layout
  const trend = text(config.trend)
  const trendPositive = !trend.trim().startsWith('-')
  const Icon = icons[iconKey] ?? BarChart3

  return (
    <div
      className="flex h-full w-full items-center gap-4 overflow-hidden rounded-xl p-4 shadow-xs text-slate-900 dark:text-white"
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      <div
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-600/20 dark:text-blue-400"
        style={{
          background: typeof config.iconBackground === 'string' ? text(config.iconBackground) : undefined,
          color: typeof config.iconColor === 'string' ? text(config.iconColor) : undefined,
        }}
      >
        <Icon size={25} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className="truncate text-xs font-medium text-slate-500 dark:text-slate-400"
            style={{ color: typeof config.labelColor === 'string' ? text(config.labelColor) : undefined }}
          >
            {label}
          </p>
          {isBad && <WifiOff size={12} className="text-slate-400" aria-label={t('widgets.dataState.bad')} />}
          {isSample && <SampleValueMarker />}
        </div>
        <p
          className="truncate text-2xl font-bold tracking-tight"
          style={{
            fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
            color: valueColor,
            background: valueBg,
          }}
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
              background: typeof config.trendBackground === 'string' ? text(config.trendBackground) : undefined,
              color: typeof config.trendColor === 'string' ? text(config.trendColor) : undefined,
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

export function PanelWidget({ widget, onNavigate, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasCustomBg = typeof config.background === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  const title = config.title ? String(config.title) : ''
  const titleIcon = text(config.titleIcon)
  const headerExtra = config.headerExtra !== undefined ? String(config.headerExtra) : ''
  const viewAll =
    typeof config.viewAll === 'object' && config.viewAll !== null ? (config.viewAll as { label?: string }) : null
  const viewAllLabel = viewAll?.label || ''
  const viewAllScreenId = text(config.viewAllScreenId)

  const TitleIconComponent =
    titleIcon && iconNameSet.has(titleIcon as IconName) ? <DynamicIcon name={titleIcon as IconName} size={16} /> : null

  const handleViewAll = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewAllScreenId && onNavigate) {
      onNavigate(viewAllScreenId)
    }
  }

  const showHeader = Boolean(title || config.description || headerExtra || viewAllLabel)

  return (
    <div
      className={`h-full w-full overflow-hidden ${
        hasCustomBg ? '' : 'bg-white dark:bg-slate-900/90'
      } ${hasCustomBorder ? '' : 'border border-slate-200 dark:border-slate-800'}`}
      style={{ borderRadius: number(config.radius, 12) }}
    >
      {showHeader ? (
        <div
          className={`flex items-center justify-between border-b px-4 py-2.5 text-sm font-semibold ${
            hasCustomTitleColor ? '' : 'text-slate-900 dark:text-white'
          } ${hasCustomDivider ? '' : 'border-slate-100 dark:border-slate-800'}`}
          style={{
            color: hasCustomTitleColor ? text(config.titleColor) : undefined,
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {TitleIconComponent}
            <div className="min-w-0">
              <span className="truncate">{title}</span>
              {config.description ? (
                <p className="mt-0.5 truncate text-xs font-normal opacity-70">{String(config.description)}</p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra ? (
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{headerExtra}</span>
            ) : null}
            {viewAllLabel ? (
              runtime ? (
                viewAllScreenId && onNavigate ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleViewAll}
                    className="h-7 px-2 text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400"
                    aria-label={viewAllLabel}
                  >
                    {viewAllLabel}
                  </Button>
                ) : null
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className={cn(
                    'h-7 px-2 text-xs text-blue-600 dark:text-blue-400 pointer-events-none',
                    !viewAllScreenId && 'border border-dashed border-amber-400/60 opacity-70',
                  )}
                  title={!viewAllScreenId ? t('widgets.panel.viewAllUnset', 'Chưa chọn màn hình đích') : undefined}
                >
                  {viewAllLabel}
                </Button>
              )
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function IconWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // The widget frame (WidgetRenderer) paints background, border and radius.
  if (iconSetOf(config) === 'svg') {
    return (
      <SvgCodeIcon
        svg={config.svg}
        color={config.color}
        alt={text(config.alt, svgIconPreset(config.svgPreset)?.title ?? '')}
      />
    )
  }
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
      className="relative flex h-full w-full items-center justify-center p-1"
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
      {Boolean(config.badgeDot) && (
        <span
          className="pointer-events-none absolute top-1 right-1 h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: text(config.badgeColor, '#ef4444') }}
        />
      )}
    </div>
  )
}

/** SVG code of an ICON widget, cleaned and drawn as an image (never as live markup). */
function SvgCodeIcon({ svg, color, alt }: { svg: unknown; color: unknown; alt: string }) {
  const { t } = useTranslation()
  const url = useMemo(() => svgIconUrl(svg, color), [svg, color])
  return url ? (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className="pointer-events-none h-full w-full select-none object-contain"
    />
  ) : (
    <div className="grid h-full w-full place-items-center text-[10px] text-muted-foreground">
      {t('widgets.svgInvalid')}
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

export function DateTimeWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const configured = text(config.text)
  const timeSource = typeof config.timeSource === 'string' ? config.timeSource : 'realtime'
  const hasCustomTime = timeSource === 'custom' && Boolean(config.customTime)
  const hasBoundValue = value !== undefined && value !== null && value !== ''
  const isRealtime = !configured && !hasCustomTime && !hasBoundValue

  // WidgetRenderer is memoized, so parent renders no longer refresh the clock;
  // it ticks on its own and only this widget re-renders when in realtime mode.
  const now = useNow(isRealtime)

  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomIconColor = typeof config.iconColor === 'string'
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : undefined
  const showIcon = config.showIcon !== false
  const bold = config.bold === true
  const textAlign = typeof config.textAlign === 'string' ? config.textAlign : 'center'

  const displayDate = resolveDisplayDate({
    value,
    timeSource,
    customTime: config.customTime,
    timeOffsetMinutes: typeof config.timeOffsetMinutes === 'number' ? config.timeOffsetMinutes : undefined,
    now,
  })

  const formatPattern =
    typeof config.format === 'string' && config.format.trim()
      ? config.format === 'custom' && typeof config.customFormat === 'string' && config.customFormat.trim()
        ? config.customFormat.trim()
        : config.format.trim()
      : DEFAULT_DATE_TIME_FORMAT

  if (config.layout === 'stacked' || config.format === 'stacked') {
    const timeStr = configured || formatDateTime(displayDate, 'HH:mm:ss')
    const dateStr = formatDateTime(displayDate, 'DD/MM/YYYY')
    const iconBg = typeof config.iconBackground === 'string' ? config.iconBackground : undefined
    const dateColor = typeof config.dateColor === 'string' ? config.dateColor : undefined

    return (
      <div
        className={cn(
          'flex h-full w-full select-none items-center gap-2.5 px-2',
          textAlign === 'left' && 'justify-start',
          textAlign === 'right' && 'justify-end',
          textAlign === 'center' && 'justify-center',
        )}
      >
        {showIcon && (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{
              backgroundColor: iconBg ?? 'rgba(56, 189, 248, 0.15)',
              color: hasCustomIconColor ? text(config.iconColor) : '#38bdf8',
            }}
          >
            <Clock3 size={18} />
          </div>
        )}
        <div
          className={cn(
            'flex flex-col justify-center leading-tight',
            textAlign === 'left' && 'items-start text-left',
            textAlign === 'right' && 'items-end text-right',
            textAlign === 'center' && 'items-center text-center',
          )}
        >
          <span
            className={cn(
              'font-mono text-sm tracking-tight text-slate-900 dark:text-white',
              bold ? 'font-bold' : 'font-semibold',
            )}
            style={{
              color: hasCustomTextColor ? text(config.textColor) : undefined,
              fontSize: fontSize ?? 15,
            }}
          >
            {timeStr}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400" style={{ color: dateColor }}>
            {dateStr}
          </span>
        </div>
      </div>
    )
  }

  const displayText = configured || formatDateTime(displayDate, formatPattern)

  return (
    <div
      className={cn(
        'flex h-full w-full items-center gap-2 font-mono text-slate-700 dark:text-slate-300 px-2',
        !fontSize && 'text-sm',
        bold ? 'font-bold' : 'font-medium',
        textAlign === 'left' && 'justify-start text-left',
        textAlign === 'right' && 'justify-end text-right',
        textAlign === 'center' && 'justify-center text-center',
      )}
      style={{
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        fontSize,
      }}
    >
      {showIcon && (
        <Clock3
          size={fontSize ? Math.round(fontSize * 1.1) : 16}
          className={hasCustomIconColor ? '' : 'text-slate-500 dark:text-slate-400 shrink-0'}
          style={{ color: hasCustomIconColor ? text(config.iconColor) : undefined }}
        />
      )}
      <span>{displayText}</span>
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
