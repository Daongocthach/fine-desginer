import { HMI_COLORS } from '../constants/hmi-colors.constants'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { useTranslation } from 'react-i18next'
import { Cog, Fan, Flame, RadioTower, RotateCw, Wind, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import {
  ALARM_STATES,
  deviceActiveStates,
  isActiveState,
  widgetNumber as number,
  widgetText as text,
} from '../utils/widget-values.utils'

const equipmentIcons: Record<string, LucideIcon> = {
  MOTOR: Cog,
  PUMP: RotateCw,
  VALVE: Wind,
  CONVEYOR: Cog,
  FAN: Fan,
  SENSOR: RadioTower,
  HEATER: Flame,
  CIRCUIT_BREAKER: Zap,
}
/** Equipment state codes with a translated badge label; other values are shown as configured. */
const KNOWN_STATES = new Set(['running', 'stopped', 'standby', 'open', 'closed', 'on', 'off', 'normal'])
/** Strings that are a number or a boolean ("1", "0", "true"): labeled running/stopped like the value itself. */
const NUMERIC_OR_BOOLEAN = /^(true|false|[-+]?\d+(\.\d+)?)$/i

function isAlarmState(value: unknown): boolean {
  return typeof value === 'string' && ALARM_STATES.includes(value.trim().toLowerCase())
}

import { WifiOff } from 'lucide-react'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { bindingDataState, formatLocaleNumber, isStrictData } from '../utils/data-state.utils'
import { SampleDataBadge, SampleValueMarker } from './SampleData'
import { scadaMaskStyle, scadaSymbolUrl } from '../utils/scada-symbols.utils'

export function IndustrialWidget({ widget, value, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const config = widget.config
  const strict = isStrictData(config)
  const sampleAllowed = useWidgetSampleMode(runtime)

  const dataState = strict ? bindingDataState(widget, 'state', tagSnapshot) : 'good'
  const isBound = dataState !== 'unbound'
  const hasLiveReading = dataState === 'good' || dataState === 'uncertain'

  let source: unknown
  let isSample = false

  if (strict) {
    if (hasLiveReading && value !== undefined) {
      source = value
    } else if (!isBound && sampleAllowed && config.sampleValue !== undefined && config.sampleValue !== '') {
      source = config.sampleValue
      isSample = true
    } else {
      source = undefined
    }
  } else {
    source = value ?? config.running ?? config.state
  }

  const isAlarm = isActiveState(config.alarm) || isAlarmState(source) || isAlarmState(config.state)
  const isBad = dataState === 'bad'
  const running = source !== undefined && isActiveState(source, deviceActiveStates(type))

  const runningColor = text(config.runningColor, HMI_COLORS.ok)
  const stoppedColor = text(config.stoppedColor, '#64748b')
  const alarmColor = text(config.alarmColor, HMI_COLORS.bad)
  const noDataColor = text(config.noDataColor, HMI_COLORS.neutral)

  const statusColor = isAlarm
    ? alarmColor
    : isBad
      ? noDataColor
      : source === undefined && strict
        ? noDataColor
        : running
          ? runningColor
          : stoppedColor

  const color = text(config.color, statusColor)
  const hasCustomBadgeBg = typeof config.badgeBackground === 'string'
  const hasCustomBadgeColor = typeof config.badgeColor === 'string'

  let stateLabel: string
  if (strict && source === undefined) {
    stateLabel = isBad ? t('widgets.dataState.bad', 'Mất kết nối') : t('widgets.pump.noData', 'Không có dữ liệu')
  } else if (isAlarm) {
    stateLabel = t('widgets.states.alarm')
  } else if (typeof source === 'string' && KNOWN_STATES.has(source.toLowerCase())) {
    stateLabel = t(`widgets.states.${source.toLowerCase()}`)
  } else if (typeof source === 'string' && source && !NUMERIC_OR_BOOLEAN.test(source)) {
    stateLabel = source
  } else {
    stateLabel = t(running ? 'widgets.states.running' : 'widgets.states.stopped')
  }

  const display = typeof config.display === 'string' ? config.display : 'full'
  const stateKey = isAlarm ? 'fault' : running ? 'running' : 'stopped'
  const symbols = (config.symbols as Record<string, string> | undefined) ?? {}
  const symbolId = symbols[stateKey] || (type === 'PUMP' ? 'pid-pumpcentri1' : undefined)
  const symbolUrl = symbolId ? scadaSymbolUrl(symbolId) : undefined

  // 1. BADGE only mode
  if (display === 'badge') {
    return (
      <span
        className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
          hasCustomBadgeBg ? '' : 'bg-hmi-surface-muted '
        }`}
        style={{
          background: hasCustomBadgeBg ? text(config.badgeBackground) : undefined,
          color: hasCustomBadgeColor ? text(config.badgeColor) : color,
        }}
      >
        {isBad && <WifiOff size={11} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
        <span className={isSample ? 'italic opacity-90' : undefined}>{stateLabel}</span>
        {isSample && <SampleValueMarker />}
      </span>
    )
  }

  // 2. SYMBOL only mode
  if (display === 'symbol') {
    return (
      <div className="relative flex h-full w-full items-center justify-center p-1" style={{ color }}>
        {symbolUrl ? (
          <div
            className="h-full w-full max-h-full max-w-full"
            style={scadaMaskStyle(symbolUrl, color)}
            role="img"
            aria-label={stateLabel}
          />
        ) : (
          (() => {
            const Icon = equipmentIcons[type] ?? Cog
            return <Icon size={Math.min(widget.width, widget.height) * 0.7} />
          })()
        )}
        {isSample && (
          <div className="absolute right-0 top-0">
            <SampleValueMarker />
          </div>
        )}
        {isBad && (
          <div className="absolute right-0 bottom-0 text-hmi-text-muted">
            <WifiOff size={13} aria-label={t('widgets.dataState.bad')} />
          </div>
        )}
      </div>
    )
  }

  // 3. FULL mode (default)
  const Icon = equipmentIcons[type] ?? Cog
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg p-2 text-center shadow-xs"
      style={{ color }}
    >
      {symbolUrl ? (
        <div
          className="h-10 w-10 shrink-0"
          style={scadaMaskStyle(symbolUrl, color)}
          role="img"
          aria-label={stateLabel}
        />
      ) : (
        <Icon size={Math.min(widget.width, widget.height) * 0.42} />
      )}
      <strong className="truncate text-xs text-hmi-text ">
        {text(config.label, widget.name || t(`designer.palette.items.${type}`, { defaultValue: type }))}
      </strong>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] uppercase font-semibold ${
          hasCustomBadgeBg ? '' : 'bg-hmi-surface-muted '
        }`}
        style={{
          background: hasCustomBadgeBg ? text(config.badgeBackground) : undefined,
          color: hasCustomBadgeColor ? text(config.badgeColor) : color,
        }}
      >
        {isBad && <WifiOff size={10} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
        <span className={isSample ? 'italic opacity-90' : undefined}>{stateLabel}</span>
        {isSample && <SampleValueMarker />}
      </span>
    </div>
  )
}

export function TankWidget({ widget, value, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const strict = isStrictData(config)
  const sampleAllowed = useWidgetSampleMode(runtime)

  const dataState = strict ? bindingDataState(widget, 'value', tagSnapshot) : 'good'
  const isBound = dataState !== 'unbound'
  const hasLiveReading = dataState === 'good' || dataState === 'uncertain'

  let current: number | undefined
  let isSample = false

  if (strict) {
    if (hasLiveReading && typeof value === 'number') {
      current = value
    } else if (!isBound && sampleAllowed && typeof config.sampleValue === 'number') {
      current = config.sampleValue
      isSample = true
    } else {
      current = undefined
    }
  } else {
    current = typeof value === 'number' ? value : number(config.value, 60)
  }

  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const validRange = max > min
  const decimals = typeof config.decimals === 'number' ? config.decimals : 0

  const percent =
    validRange && current !== undefined ? Math.max(0, Math.min(100, ((current - min) / (max - min)) * 100)) : 0
  const hasFill = current !== undefined

  const label = text(config.label)
  const code = text(config.code)
  const shape = typeof config.shape === 'string' ? config.shape : 'basin'
  const showScale = config.showScale === true
  const scaleTicks =
    typeof config.scaleTicks === 'number' && config.scaleTicks >= 2 ? Math.min(11, Math.floor(config.scaleTicks)) : 5

  const hasCustomTankBorder = typeof config.tankBorderColor === 'string'
  const hasCustomEmptyColor = typeof config.emptyColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'

  const formattedValue = current !== undefined ? formatLocaleNumber(current, decimals, locale) : '—'
  const isBad = dataState === 'bad'

  // Generate tick markers
  const ticks: Array<{ val: number; pct: number }> = []
  if (showScale && validRange) {
    for (let i = 0; i < scaleTicks; i++) {
      const pct = (i / (scaleTicks - 1)) * 100
      const val = min + (i / (scaleTicks - 1)) * (max - min)
      ticks.push({ val, pct })
    }
  }

  return (
    <div className="relative flex h-full w-full flex-col items-center gap-1.5 p-1 text-hmi-text ">
      {isSample && <SampleDataBadge className="right-0 top-0" />}
      {label || code ? (
        <div className="flex max-w-full items-baseline gap-1 truncate text-xs font-semibold">
          <span style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}>{label}</span>
          {code && <span className="font-mono text-[10px] text-hmi-text-muted">({code})</span>}
        </div>
      ) : null}

      <div className="relative flex min-h-0 w-full flex-1 items-stretch justify-center gap-1.5 px-2">
        {/* Scale bar on the left */}
        {showScale && validRange && (
          <div className="flex flex-col justify-between py-1 text-right font-mono text-[9px] text-hmi-text-muted select-none">
            {ticks
              .slice()
              .reverse()
              .map((tk, idx) => (
                <div key={idx} className="flex items-center justify-end gap-1">
                  <span>{formatLocaleNumber(tk.val, 0, locale)}</span>
                  <span className="h-[1px] w-1.5 bg-slate-400" />
                </div>
              ))}
          </div>
        )}

        {/* Tank Body & Liquid Fill */}
        <div
          className={`relative min-h-0 flex-1 overflow-hidden border-2 ${
            shape === 'cylinder' ? 'rounded-2xl' : shape === 'rect' ? 'rounded-none' : 'rounded-b-2xl'
          } ${hasCustomTankBorder ? '' : 'border-hmi-border '} ${hasCustomEmptyColor ? '' : 'bg-hmi-surface-muted '}`}
          style={{
            borderColor: hasCustomTankBorder ? text(config.tankBorderColor) : undefined,
            background: hasCustomEmptyColor ? text(config.emptyColor) : undefined,
          }}
        >
          {hasFill && (
            <div
              className="absolute bottom-0 w-full transition-[height] duration-300"
              data-testid="tank-fill"
              style={{
                height: `${percent}%`,
                backgroundColor: text(config.color, text(config.fillColor, '#38bdf8')),
              }}
            />
          )}
          {isBad && (
            <div className="absolute inset-0 flex items-center justify-center text-hmi-text-muted">
              <WifiOff size={18} aria-label={t('widgets.dataState.bad')} />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 font-mono text-xs font-bold text-hmi-text-secondary ">
        <span
          className={isSample ? 'italic opacity-90' : undefined}
          style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
        >
          {formattedValue}
        </span>
        <span className="text-[10px] font-normal text-hmi-text-muted">{text(config.unit, '%')}</span>
        {isSample && <SampleValueMarker />}
      </div>
    </div>
  )
}

export function PipeWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const vertical = config.direction === 'vertical'
  return (
    <div className={`flex h-full w-full items-center justify-center ${vertical ? 'flex-col' : ''}`}>
      <div
        className={`${vertical ? 'h-full w-3' : 'h-3 w-full'} rounded-full border`}
        style={{
          borderColor: text(config.borderColor, HMI_COLORS.neutral),
          background: isActiveState(config.flowing)
            ? `repeating-linear-gradient(${vertical ? '0deg' : '90deg'}, ${text(config.flowColor, '#38bdf8')} 0 10px, ${text(config.flowHighlightColor, '#bae6fd')} 10px 20px)`
            : text(config.color, HMI_COLORS.neutral),
        }}
      />
    </div>
  )
}
