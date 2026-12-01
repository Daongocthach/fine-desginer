import { cn } from '@/utils/cn'
import { isGradientPaint, paintFallbackColor, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, BarChart3, Bell, Box, Clock3, Factory, Gauge, Settings, TriangleAlert, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { iconSetOf, scadaSymbol } from '../utils/scada-symbols.utils'
import { scadaFillsFrame } from '../utils/scada-resize.utils'
import {
  basicFontStyle,
  formatWidgetNumber,
  valueDecimals,
  widgetNumber as number,
  widgetText as text,
} from '../utils/widget-values.utils'
import { svgIconUrl } from '../utils/svg-icon.utils'
import { ScadaSymbolView } from './ScadaSymbolView'
import { FlexPipeView } from './FlexPipeView'
import { ScadaDialView } from './ScadaDialView'
import { ScadaAnimationLayer } from './ScadaAnimationLayer'
import { isScadaAnimationRunning, readScadaAnimation, scadaAnimationModeOf } from '../utils/scada-animation.utils'
import { pipeConditionUnavailable } from '../utils/flex-pipe.utils'
import { DEFAULT_DATE_TIME_FORMAT, formatDateTime, resolveDisplayDate } from '../utils/date-time-widget.utils'

/** Defaults the inspector shows for KPI/stat cards (`WidgetPropertyPanel`); drawn while the config leaves them unset. */
const CARD_ICON_BACKGROUND = 'color-mix(in srgb, var(--hmi-accent) 12%, transparent)'
const TREND_UP_COLOR = 'var(--hmi-ok)'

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

  const titleFontSize = typeof config.titleFontSize === 'number' ? config.titleFontSize : undefined
  const iconSize = titleFontSize ? Math.round(titleFontSize * 1.15) : 16
  const titleIconColor = typeof config.titleIconColor === 'string' ? text(config.titleIconColor) : undefined
  const titleIconPaint = useSvgPaint(titleIconColor, `panel-icon-${widget.id}`)
  const TitleIconComponent =
    titleIcon && iconNameSet.has(titleIcon as IconName) ? (
      <>
        {titleIconPaint.defs && (
          <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
            <defs>{titleIconPaint.defs}</defs>
          </svg>
        )}
        <DynamicIcon
          name={titleIcon as IconName}
          size={iconSize}
          color={titleIconPaint.defs ? titleIconPaint.paint : undefined}
          className="shrink-0"
          style={titleIconPaint.defs ? undefined : { color: titleIconColor }}
        />
      </>
    ) : null
  const extraIcon = text(config.headerExtraIcon)
  const ExtraIconComponent =
    extraIcon && iconNameSet.has(extraIcon as IconName) ? (
      <DynamicIcon name={extraIcon as IconName} size={14} className="shrink-0" />
    ) : null
  const viewAllColor = typeof config.viewAllColor === 'string' ? text(config.viewAllColor) : undefined
  const headerPadding = typeof config.headerPadding === 'number' ? config.headerPadding : undefined
  const panelTitleColor = hasCustomTitleColor ? text(config.titleColor) : undefined
  const isGradTitle = isGradientPaint(panelTitleColor)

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
        hasCustomBg ? '' : 'bg-hmi-surface '
      } ${hasCustomBorder ? '' : 'border border-hmi-border-subtle '}`}
      style={{ borderRadius: number(config.radius, 12) }}
    >
      {showHeader ? (
        <div
          className={`flex items-center justify-between border-b px-4 py-2.5 text-sm font-semibold ${
            hasCustomTitleColor ? '' : 'text-hmi-text '
          } ${hasCustomDivider ? '' : 'border-hmi-border-subtle '}`}
          style={{
            color: isGradTitle ? undefined : panelTitleColor,
            ...(hasCustomDivider ? paintToCss(text(config.dividerColor), 'border') : {}),
            fontSize: titleFontSize,
            fontWeight: typeof config.titleFontWeight === 'number' ? config.titleFontWeight : undefined,
            textTransform: config.titleUppercase === true ? 'uppercase' : undefined,
            letterSpacing: config.titleUppercase === true ? '0.01em' : undefined,
            padding:
              headerPadding !== undefined ? `${Math.round(headerPadding * 0.75)}px ${headerPadding}px` : undefined,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {TitleIconComponent}
            <div className="min-w-0">
              <span className="block truncate" style={isGradTitle ? paintToCss(panelTitleColor, 'text') : undefined}>
                {title}
              </span>
              {config.description ? (
                <p className="mt-0.5 truncate text-xs font-normal opacity-70">{String(config.description)}</p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra ? (
              <span
                className="flex items-center gap-1.5 text-xs font-normal normal-case text-hmi-text-muted"
                style={{
                  ...paintToCss(typeof config.headerExtraColor === 'string' ? text(config.headerExtraColor) : undefined, 'text'),
                  fontSize: titleFontSize ? Math.max(12, Math.round(titleFontSize * 0.8)) : undefined,
                }}
              >
                {ExtraIconComponent}
                {headerExtra}
              </span>
            ) : null}
            {viewAllLabel ? (
              runtime ? (
                viewAllScreenId && onNavigate ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleViewAll}
                    className="h-7 px-2 text-xs font-medium normal-case text-hmi-accent hover:bg-hmi-surface-muted hover:text-hmi-accent/80"
                    style={paintToCss(viewAllColor, 'text')}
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
                  style={paintToCss(viewAllColor, 'text')}
                  className={cn(
                    'h-7 px-2 text-xs font-medium normal-case text-hmi-accent pointer-events-none',
                    !viewAllScreenId && 'underline decoration-dashed decoration-hmi-warn/70 underline-offset-4',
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

function IconGraphic({ widget, values, runtime, tagSnapshot }: WidgetComponentProps) {
  const config = widget.config
  const locale = useWidgetLocale()
  const sampleAllowed = useWidgetSampleMode(runtime)
  const lucideColor = text(config.color, 'var(--hmi-accent)')
  const lucidePaint = useSvgPaint(lucideColor, `lucide-${widget.id}`)
  // The widget frame (WidgetRenderer) paints background, border and radius.
  if (iconSetOf(config) === 'gauge') {
    return <ScadaDialView config={config} alt={text(config.alt, widget.name ?? '')} locale={locale} />
  }
  if (iconSetOf(config) === 'pipe') {
    return (
      <FlexPipeView
        config={config}
        width={widget.width}
        height={widget.height}
        alt={text(config.alt, widget.name ?? '')}
        stopped={runtime === true && pipeConditionUnavailable(widget, tagSnapshot, values)}
      />
    )
  }
  // SVG code icons can no longer be created; saved ones keep drawing.
  if (iconSetOf(config) === 'svg') {
    return <SvgCodeIcon svg={config.svg} color={config.color} alt={text(config.alt, widget.name ?? '')} />
  }
  if (iconSetOf(config) === 'scada') {
    const symbol = scadaSymbol(config.symbol)
    const fill = scadaFillsFrame(config)
    const graphic = (
      <ScadaSymbolView
        config={config}
        width={widget.width}
        height={widget.height}
        alt={text(config.alt, symbol?.title ?? '')}
      />
    )
    if (!symbol || scadaAnimationModeOf(config) === 'off') return graphic
    return (
      <ScadaAnimationLayer
        viewWidth={symbol.width}
        viewHeight={symbol.height}
        fill={fill}
        settings={readScadaAnimation(config)}
        running={isScadaAnimationRunning(widget, { runtime, snapshot: tagSnapshot, values })}
      >
        {graphic}
      </ScadaAnimationLayer>
    )
  }
  const requestedIcon = text(config.icon, 'activity')
  const iconName = (iconNameSet.has(requestedIcon) ? requestedIcon : 'activity') as IconName
  return (
    <div
      className="relative flex h-full w-full items-center justify-center p-1"
      style={lucidePaint.defs ? undefined : { color: lucideColor }}
    >
      {lucidePaint.defs && (
        <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
          <defs>{lucidePaint.defs}</defs>
        </svg>
      )}
      <DynamicIcon
        name={iconName}
        color={lucidePaint.defs ? lucidePaint.paint : undefined}
        size="100%"
        className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
        style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
        strokeWidth={number(config.strokeWidth, 2)}
        absoluteStrokeWidth={config.absoluteStrokeWidth === true}
        fallback={() => (
          <Activity
            size="100%"
            color={lucidePaint.defs ? lucidePaint.paint : undefined}
            className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
            style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
          />
        )}
      />
      {Boolean(config.badgeDot) && !iconBadgeText(config, values?.badge, sampleAllowed) && (
        <span
          className="pointer-events-none absolute top-1 right-1 h-2.5 w-2.5 rounded-full"
          style={paintToCss(text(config.badgeColor, 'var(--hmi-bad)'), 'background')}
        />
      )}
      {iconBadgeText(config, values?.badge, sampleAllowed) && (
        <span
          className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-2xs font-bold leading-none text-hmi-surface shadow ring-2 ring-hmi-surface/80"
          style={paintToCss(text(config.badgeColor, 'var(--hmi-bad)'), 'background')}
        >
          {iconBadgeText(config, values?.badge, sampleAllowed)}
        </span>
      )}
    </div>
  )
}

/**
 * Count bubble of an ICON (e.g. active alarms on a bell): the bound `badge`
 * value, else `config.badge`; `config.sampleBadge` only where sample data may show.
 * Zero hides the bubble.
 */
function iconBadgeText(config: Record<string, unknown>, bound: unknown, sampleAllowed: boolean): string | null {
  const raw =
    bound !== undefined
      ? bound
      : config.badge !== undefined
        ? config.badge
        : sampleAllowed
          ? config.sampleBadge
          : undefined
  if (raw === undefined || raw === null || raw === '') return null
  const count = Number(raw)
  if (Number.isFinite(count)) return count <= 0 ? null : count > 99 ? '99+' : String(Math.round(count))
  return String(raw)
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
    <div className="grid h-full w-full place-items-center text-3xs text-hmi-text-muted">{t('widgets.svgInvalid')}</div>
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
  const barRadius = number(config.barRadius, 999)
  const vertical = config.orientation === 'vertical'

  // The bar is the whole widget, so resizing the widget resizes the bar.
  return (
    <div
      role="progressbar"
      aria-label={widget.name || t('widgets.fallback.progress')}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={current}
      className="relative h-full w-full overflow-hidden bg-hmi-border-subtle"
      style={{ borderRadius: barRadius, background: hasCustomTrack ? text(config.trackColor) : undefined }}
    >
      <div
        className={
          vertical ? 'absolute inset-x-0 bottom-0 transition-[height]' : 'absolute inset-y-0 left-0 transition-[width]'
        }
        style={{
          [vertical ? 'height' : 'width']: `${percentage}%`,
          borderRadius: barRadius,
          ...paintToCss(text(config.color, 'var(--hmi-accent)'), 'background'),
        }}
      />
      {showValue && (
        <strong
          className="absolute inset-0 flex items-center justify-center overflow-hidden font-mono text-xs leading-none text-hmi-text "
          style={hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : undefined}
        >
          {valueText}
        </strong>
      )}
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
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : undefined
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
    const dateColor = typeof config.dateColor === 'string' ? config.dateColor : undefined

    return (
      <div
        className={cn(
          'flex h-full w-full select-none items-center px-2',
          textAlign === 'left' && 'justify-start',
          textAlign === 'right' && 'justify-end',
          textAlign === 'center' && 'justify-center',
        )}
      >
        <div
          className={cn(
            'flex flex-col justify-center leading-tight',
            textAlign === 'left' && 'items-start text-left',
            textAlign === 'right' && 'items-end text-right',
            textAlign === 'center' && 'items-center text-center',
          )}
        >
          {config.dateFirst === true && (
            <span className="font-mono text-xs text-hmi-text-muted" style={paintToCss(dateColor, 'text')}>
              {dateStr}
            </span>
          )}
          <span
            className={cn('font-mono text-sm tracking-tight text-hmi-text ', bold ? 'font-bold' : 'font-semibold')}
            style={{
              ...(hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : {}),
              ...basicFontStyle(config),
              fontSize: fontSize ?? 15,
            }}
          >
            {timeStr}
          </span>
          {config.dateFirst !== true && (
            <span className="font-mono text-2xs text-hmi-text-muted" style={paintToCss(dateColor, 'text')}>
              {dateStr}
            </span>
          )}
        </div>
      </div>
    )
  }

  const displayText = configured || formatDateTime(displayDate, formatPattern)

  return (
    <div
      className={cn(
        'flex h-full w-full items-center font-mono text-hmi-text-secondary px-2',
        !fontSize && 'text-sm',
        bold ? 'font-bold' : 'font-medium',
        textAlign === 'left' && 'justify-start text-left',
        textAlign === 'right' && 'justify-end text-right',
        textAlign === 'center' && 'justify-center text-center',
      )}
      style={{
        ...(hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : {}),
        ...basicFontStyle(config),
      }}
    >
      <span>{displayText}</span>
    </div>
  )
}

/** One icon component for symbols, labels and optional data-driven status/readout. */
export function IconWidget(props: WidgetComponentProps) {
  const { t } = useTranslation()
  const { config } = props.widget
  const showStatus = config.iconShowStatus === true
  const showValue = config.iconShowValue === true
  // These tanks include their title and level in the drawing, including on saved widgets
  // that still enable the old footer readout.
  if (
    config.iconSet === 'scada' &&
    (config.symbol === 'template-water-tank' || config.symbol === 'template-raw-water-basin')
  )
    return <IconGraphic {...props} />
  if (!showStatus && !showValue) return <IconGraphic {...props} />
  const state = text(config.iconResolvedState, 'stopped')
  const label = text(config.label)
  const reading = config.iconDisplayValue
  const iconTextColor = text(config.color, 'var(--hmi-neutral)')
  const isGradColor = isGradientPaint(iconTextColor)
  return (
    <div
      className="flex h-full w-full flex-col items-center gap-1 p-1"
      style={{ color: isGradColor ? paintFallbackColor(iconTextColor) : iconTextColor }}
    >
      {config.iconHideGraphic !== true && (
        <div className="min-h-0 w-full flex-1">
          <IconGraphic {...props} />
        </div>
      )}
      {label && (
        <strong className="max-w-full truncate text-xs" style={isGradColor ? paintToCss(iconTextColor, 'text') : undefined}>
          {label}
        </strong>
      )}
      {showStatus && (
        <span className="text-xs" style={paintToCss(text(config.badgeBackground), 'background')}>
          {text(config.iconResolvedLabel) || (state === 'noData' ? t('widgets.noData') : t(`widgets.states.${state}`))}
        </span>
      )}
      {showValue && (
        <span className="text-xs" style={isGradColor ? paintToCss(iconTextColor, 'text') : undefined}>
          {typeof reading === 'number' ? formatWidgetNumber(reading, config.decimals) : '—'} {text(config.unit, '%')}
        </span>
      )}
    </div>
  )
}
