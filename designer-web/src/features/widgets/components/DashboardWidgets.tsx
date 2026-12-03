import { cn } from '@/utils/cn'
import { isGradientPaint, paintFallbackColor, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useTranslation } from 'react-i18next'
import { BarChart3 } from 'lucide-react'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { basicFontStyle, valueDecimals, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'

/** Defaults the inspector shows for KPI/stat cards (`WidgetPropertyPanel`); drawn while the config leaves them unset. */
const CARD_ICON_BACKGROUND = 'color-mix(in srgb, var(--hmi-accent) 12%, transparent)'
const TREND_UP_COLOR = 'var(--hmi-ok)'


import { WifiOff } from 'lucide-react'
import { icons, iconNameSet } from './dashboard-icons'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { bindingDataState, formatDurationSeconds, formatLocaleNumber, isStrictData } from '../utils/data-state.utils'
import { matchesRule } from '../utils/binding-values.utils'
import { SampleValueMarker } from './SampleData'
import { FlowMeter } from './scada/FlowMeter'
import { PressureGauge } from './scada/PressureGauge'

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

  const decimals = valueDecimals(config.decimals)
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

  const warningColor = text(config.warningColor, 'var(--hmi-warn)')
  const alarmColor = text(config.alarmColor, 'var(--hmi-bad)')
  const badColor = text(config.badColor, 'var(--hmi-neutral)')

  const statusColor = isAlarm ? alarmColor : isWarning ? warningColor : undefined
  const hasCustomTextColor = typeof config.textColor === 'string'
  const valueColor =
    mappedColor ||
    statusColor ||
    (hasCustomTextColor ? undefined : typeof config.color === 'string' ? config.color : undefined)

  const valueBg = mappedBg || (typeof config.valueBackground === 'string' ? config.valueBackground : undefined)
  const iconColorStr = typeof config.iconColor === 'string' ? text(config.iconColor) : undefined
  const numIconPaint = useSvgPaint(iconColorStr, `num-icon-${widget.id}`)
  const resolvedTextColor = valueColor || (hasCustomTextColor ? text(config.textColor) : undefined)
  const numericIconEl = IconComponent ? (
    <>
      {numIconPaint.defs && (
        <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
          <defs>{numIconPaint.defs}</defs>
        </svg>
      )}
      {iconKey && iconNameSet.has(iconKey as IconName) ? (
        <DynamicIcon
          name={iconKey as IconName}
          size={20}
          color={numIconPaint.defs ? numIconPaint.paint : undefined}
        />
      ) : icons[iconKey] ? (
        (() => {
          const C = icons[iconKey]!
          return <C size={20} color={numIconPaint.defs ? numIconPaint.paint : undefined} />
        })()
      ) : null}
    </>
  ) : null

  // 1. INLINE layout
  if (layout === 'inline') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono font-bold"
        style={{
          ...paintToCss(resolvedTextColor, 'text'),
          ...basicFontStyle(config),
        }}
      >
        {isBad && <WifiOff size={12} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
        <span className={isSample ? 'italic opacity-90' : undefined}>{formatted}</span>
        {unit && <span className="text-[0.8em] font-normal opacity-75">{unit}</span>}
        {isSample && <SampleValueMarker />}
      </span>
    )
  }

  // 2. READOUT layout (e.g. SensorReadout on pipes)
  if (layout === 'readout') {
    const readoutBorder = isBad ? badColor : isAlarm ? alarmColor : isWarning ? warningColor : undefined
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col overflow-hidden rounded-md p-1.5 shadow-xs',
          config.showCode === false ? 'justify-center' : 'justify-between',
        )}
        style={{
          background: valueBg || '#0b2545',
          ...(readoutBorder
            ? isGradientPaint(readoutBorder)
              ? { borderWidth: 1, borderStyle: 'solid', ...paintToCss(readoutBorder, 'border') }
              : { border: `1px solid ${readoutBorder}` }
            : { border: '1px solid rgba(255,255,255,0.15)' }),
        }}
      >
        <div
          className={cn(
            'flex items-center justify-between text-3xs font-semibold tracking-wider text-hmi-border',
            config.showCode === false && 'hidden',
          )}
        >
          <span className="truncate">{code || label}</span>
          {isBad && <WifiOff size={11} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
          {isSample && <SampleValueMarker />}
        </div>
        <div
          className={cn(
            'flex items-baseline gap-1 font-mono',
            config.showCode === false ? 'justify-center' : 'justify-end',
          )}
        >
          <span
            className={`text-sm font-bold tracking-tight text-hmi-surface ${isSample ? 'italic' : ''}`}
            style={{ ...basicFontStyle(config), ...paintToCss(valueColor, 'text') }}
          >
            {formatted}
          </span>
          {unit && (
            <span
              className="text-3xs font-medium text-hmi-border"
              style={{
                ...paintToCss(typeof config.unitColor === 'string' ? text(config.unitColor) : undefined, 'text'),
                fontSize: typeof config.fontSize === 'number' ? Math.round(config.fontSize * 0.62) : undefined,
              }}
            >
              {unit}
            </span>
          )}
        </div>
      </div>
    )
  }

  // 3. ROW layout (e.g. SystemStatusPanel, DailySummaryPanel rows)
  if (layout === 'row') {
    const valueBoxWidth =
      typeof config.valueBoxWidth === 'number' && config.valueBoxWidth > 0 ? config.valueBoxWidth : 0
    const hasValueFont = typeof config.fontSize === 'number'
    const rowValueGrad = isGradientPaint(resolvedTextColor)
    return (
      <div
        className={cn(
          'flex h-full w-full items-center justify-between gap-2 overflow-hidden px-2 py-1 text-xs',
          config.divider === true && 'border-b border-hmi-border-subtle',
        )}
        style={
          config.divider === true && typeof config.dividerColor === 'string'
            ? paintToCss(text(config.dividerColor), 'border')
            : undefined
        }
      >
        <span
          className="truncate font-medium text-hmi-text-secondary "
          style={{
            ...paintToCss(typeof config.labelColor === 'string' ? text(config.labelColor) : undefined, 'text'),
            fontSize: typeof config.labelFontSize === 'number' ? config.labelFontSize : undefined,
          }}
        >
          {label}
        </span>
        <div
          className={cn(
            'flex shrink-0 items-baseline gap-1 rounded-md px-2 py-0.5 font-semibold tabular-nums',
            valueBoxWidth ? 'h-full max-h-9 items-center justify-center' : '',
            config.monospace === false ? '' : 'font-mono',
          )}
          style={{
            background: valueBg || 'transparent',
            color: rowValueGrad ? undefined : resolvedTextColor,
            width: valueBoxWidth || undefined,
            ...(hasValueFont ? { fontSize: config.fontSize as number } : {}),
            fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : undefined,
          }}
        >
          {isBad && <WifiOff size={12} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
          <span style={rowValueGrad ? paintToCss(resolvedTextColor, 'text') : undefined}>{formatted}</span>
          {unit && (
            <span
              className={cn('font-normal opacity-75', hasValueFont ? 'text-[0.72em]' : 'text-3xs')}
              style={rowValueGrad ? paintToCss(resolvedTextColor, 'text') : undefined}
            >
              {unit}
            </span>
          )}
          {isSample && <SampleValueMarker />}
        </div>
      </div>
    )
  }

  // 3b. TILE layout: icon on top, name, large value and the unit below (KPI tiles).
  if (layout === 'tile') {
    const valueSize = typeof config.fontSize === 'number' ? config.fontSize : 30
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-[0.35em] overflow-hidden p-2 text-center leading-tight text-hmi-text"
        style={{ color: hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined }}
      >
        {numericIconEl && (
          <div
            className="grid shrink place-items-center text-hmi-accent [&_svg]:h-full [&_svg]:w-full"
            style={{
              width: number(config.iconSize, 30),
              height: number(config.iconSize, 30),
              color: numIconPaint.defs ? undefined : iconColorStr,
            }}
          >
            {numericIconEl}
          </div>
        )}
        <span
          className="block max-w-full shrink-0 truncate text-sm font-medium text-hmi-text-secondary"
          style={{
            ...paintToCss(typeof config.labelColor === 'string' ? text(config.labelColor) : undefined, 'text'),
            fontSize: typeof config.labelFontSize === 'number' ? config.labelFontSize : undefined,
          }}
        >
          {label}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {isBad && <WifiOff size={14} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
          <span
            className="font-bold leading-none tracking-tight tabular-nums"
            style={{
              fontSize: valueSize,
              fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : undefined,
              ...paintToCss(valueColor || (hasCustomTextColor ? text(config.textColor) : undefined), 'text'),
            }}
          >
            {formatted}
          </span>
          {isSample && <SampleValueMarker />}
        </span>
        {unit && (
          <span
            className="text-sm text-hmi-text-muted"
            style={paintToCss(typeof config.unitColor === 'string' ? text(config.unitColor) : undefined, 'text')}
          >
            {unit}
          </span>
        )}
      </div>
    )
  }

  // 3c. INSTRUMENT layout: a field transmitter drawing (pressure gauge or inline flow meter) with the value.
  if (layout === 'instrument') {
    const numeric = rawValue !== undefined ? Number(rawValue) : Number.NaN
    const valueText = Number.isFinite(numeric) ? formatted : '—'
    const shared = {
      fit: true,
      value: Number.isFinite(numeric) ? numeric : number(config.min, 0),
      unit,
      tagCode: code,
      valueText,
      className: 'h-full w-full',
    }
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {config.instrument === 'flow' ? (
          <FlowMeter {...shared} />
        ) : (
          <PressureGauge {...shared} min={number(config.min, 0)} max={number(config.max, 10)} />
        )}
        {isSample && (
          <div className="absolute right-0 top-0">
            <SampleValueMarker />
          </div>
        )}
        {isBad && (
          <div className="absolute bottom-0 right-0 text-hmi-text-muted">
            <WifiOff size={13} aria-label={t('widgets.dataState.bad')} />
          </div>
        )}
      </div>
    )
  }

  // 4. METRIC layout (e.g. MetricCard)
  if (layout === 'metric') {
    return (
      <div
        className="flex h-full w-full flex-col justify-between overflow-hidden rounded-xl bg-hmi-surface p-3.5 shadow-xs text-hmi-text "
        style={{ color: hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined }}
      >
        <div className="flex items-center justify-between">
          <span
            className="truncate text-xs font-medium text-hmi-text-muted "
            style={paintToCss(typeof config.labelColor === 'string' ? text(config.labelColor) : undefined, 'text')}
          >
            {label}
          </span>
          <div className="flex items-center gap-1.5">
            {isBad && <WifiOff size={13} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
            {isSample && <SampleValueMarker />}
            {numericIconEl && (
              <div
                className="grid h-8 w-8 place-items-center rounded-lg text-hmi-accent"
                style={{
                  background:
                    typeof config.iconBackground === 'string' ? text(config.iconBackground) : CARD_ICON_BACKGROUND,
                  color: numIconPaint.defs ? undefined : iconColorStr,
                }}
              >
                {numericIconEl}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-baseline gap-1.5 font-mono">
          <span
            className={`truncate text-2xl font-bold tracking-tight ${isSample ? 'italic opacity-90' : ''}`}
            style={{ ...basicFontStyle(config), ...paintToCss(resolvedTextColor, 'text') }}
          >
            {formatted}
          </span>
          {unit && <span className="text-xs font-medium text-hmi-text-muted ">{unit}</span>}
        </div>
      </div>
    )
  }

  // 5. Default CARD layout
  const trend = text(config.trend)
  const trendPositive = !trend.trim().startsWith('-')
  const Icon = icons[iconKey] ?? BarChart3
  const cardValueColor = valueColor || (hasCustomTextColor ? text(config.textColor) : undefined)
  const cardTrendColor =
    typeof config.trendColor === 'string' ? text(config.trendColor) : trendPositive ? TREND_UP_COLOR : undefined

  return (
    <div
      className="flex h-full w-full items-center gap-4 overflow-hidden rounded-xl p-4 shadow-xs text-hmi-text "
      style={{ color: hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined }}
    >
      <div
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-hmi-accent"
        style={{
          background: typeof config.iconBackground === 'string' ? text(config.iconBackground) : CARD_ICON_BACKGROUND,
          color: numIconPaint.defs ? undefined : iconColorStr,
        }}
      >
        {numIconPaint.defs && (
          <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
            <defs>{numIconPaint.defs}</defs>
          </svg>
        )}
        <Icon size={25} color={numIconPaint.defs ? numIconPaint.paint : undefined} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className="truncate text-xs font-medium text-hmi-text-muted "
            style={paintToCss(typeof config.labelColor === 'string' ? text(config.labelColor) : undefined, 'text')}
          >
            {label}
          </p>
          {isBad && <WifiOff size={12} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
          {isSample && <SampleValueMarker />}
        </div>
        <p
          className="truncate text-2xl font-bold tracking-tight"
          style={{
            ...basicFontStyle(config),
            background: valueBg,
            color: isGradientPaint(cardValueColor) ? undefined : cardValueColor,
          }}
        >
          {isGradientPaint(cardValueColor) ? (
            <span style={paintToCss(cardValueColor, 'text')}>{formatted}</span>
          ) : (
            formatted
          )}
          {unit && <span className="ml-1 text-base text-hmi-text-muted ">{unit}</span>}
        </p>
        {trend && (
          <span
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-3xs font-semibold ${
              trendPositive ? 'bg-hmi-ok/10' : 'bg-hmi-bad/10 text-hmi-bad'
            }`}
            style={{
              background: typeof config.trendBackground === 'string' ? text(config.trendBackground) : undefined,
              color: isGradientPaint(cardTrendColor) ? undefined : cardTrendColor,
            }}
          >
            {isGradientPaint(cardTrendColor) ? (
              <span style={paintToCss(cardTrendColor, 'text')}>
                {trendPositive ? '↑ ' : '↓ '}
                {trend}
              </span>
            ) : (
              <>
                {trendPositive ? '↑ ' : '↓ '}
                {trend}
              </>
            )}
          </span>
        )}
      </div>
    </div>
  )
}


export { PanelWidget } from './PanelWidget'
export { ProgressBarWidget } from './ProgressBarWidget'
export { DateTimeWidget } from './DateTimeWidget'
export { IconWidget } from './IconWidget'
