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
import { MotorPump } from './scada/MotorPump'
import { RawWaterBasin } from './scada/RawWaterBasin'
import { WaterTank } from './scada/WaterTank'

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
    // `badgeStyle: 'solid'` fills the badge with the state color (white text), like a control-room status lamp.
    const solid = config.badgeStyle === 'solid'
    return (
      <span
        className={`inline-flex h-full w-full items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
          hasCustomBadgeBg || solid ? '' : 'bg-hmi-surface-muted '
        }`}
        style={{
          background: hasCustomBadgeBg ? text(config.badgeBackground) : solid ? color : undefined,
          color: hasCustomBadgeColor ? text(config.badgeColor) : solid ? '#ffffff' : color,
          fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
          boxShadow: solid ? `0 4px 10px -4px ${color}` : undefined,
        }}
      >
        {isBad && <WifiOff size={11} className="text-hmi-text-muted" aria-label={t('widgets.dataState.bad')} />}
        {/* No data: a dash keeps the badge small; the full text is its tooltip and accessible name. */}
        <span className={isSample ? 'italic opacity-90' : undefined} title={stateLabel} aria-label={stateLabel}>
          {strict && source === undefined ? '—' : stateLabel}
        </span>
        {isSample && <SampleValueMarker />}
      </span>
    )
  }

  // 2a. 3D equipment drawing (pump/motor skid) whose body color follows the state.
  if (display === '3d') {
    // Lost connection reads as "disconnected"; no binding yet is a neutral grey drawing (never "running").
    const motorStatus = isBad ? 'unknown' : isAlarm ? 'fault' : running ? 'running' : 'stopped'
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <MotorPump
          fit
          status={motorStatus}
          bodyColor={typeof config.color === 'string' ? config.color : statusColor}
          animationEnabled={config.animation !== false}
          showBadges={false}
          label={stateLabel}
          className="h-full w-full"
        />
        {isSample && (
          <div className="absolute right-0 top-0">
            <SampleValueMarker />
          </div>
        )}
        {isBad && (
          <div className="absolute bottom-0 right-0 text-hmi-text-muted">
            <WifiOff size={14} aria-label={t('widgets.dataState.bad')} />
          </div>
        )}
      </div>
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

  // 3D drawing: a stainless cylinder (`cylinder`) or a concrete basin (`rect`/`basin`).
  if (config.appearance === '3d') {
    const valueText = current !== undefined ? formattedValue : '—'
    const unitText = text(config.unit, '%')
    const waterColor = text(config.color, text(config.fillColor, shape === 'cylinder' ? '#38bdf8' : '#0284c7'))
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {shape === 'cylinder' ? (
          <WaterTank
            fit
            level={hasFill ? percent : 0}
            waveEnabled={hasFill && config.animation !== false}
            waterColor={waterColor}
            label={label}
            tagCode={code}
            unit={unitText}
            valueText={valueText}
            showScale={config.showScale !== false}
            className="h-full w-full"
          />
        ) : (
          <RawWaterBasin
            fit
            level={hasFill ? percent : 0}
            waveEnabled={hasFill && config.animation !== false}
            waterColor={waterColor}
            label={label}
            tagCode={code}
            transmitterValue={`${valueText} ${unitText}`.trim()}
            labelColor={hasCustomTextColor ? text(config.textColor) : undefined}
            className="h-full w-full"
          />
        )}
        {isSample && (
          <div className="absolute right-0 top-0">
            <SampleValueMarker />
          </div>
        )}
        {isBad && (
          <div className="absolute inset-0 flex items-center justify-center text-hmi-text-muted">
            <WifiOff size={22} aria-label={t('widgets.dataState.bad')} />
          </div>
        )}
      </div>
    )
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
  if (config.appearance === '3d') return <Pipe3D widget={widget} vertical={vertical} />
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

/** Shades of a pipe color for the cylindrical gradient (dark edge, highlight, body, dark edge). */
function pipeShades(color: string) {
  return `${color}, color-mix(in srgb, ${color} 35%, white) 32%, ${color} 58%, color-mix(in srgb, ${color} 60%, black)`
}

/**
 * Shaded pipe: a cylinder with rounded ends (segments overlap into clean elbows),
 * optional flanges, a flow arrow at the end and an animated flow when `flowing`.
 */
function Pipe3D({ widget, vertical }: { widget: WidgetComponentProps['widget']; vertical: boolean }) {
  const config = widget.config
  const length = vertical ? widget.height : widget.width
  const cross = vertical ? widget.width : widget.height
  const thickness = Math.max(4, Math.min(cross, number(config.thickness, Math.min(cross, 16))))
  const color = text(config.color, '#3b8ee8')
  const flowing = isActiveState(config.flowing)
  const flanges = typeof config.flanges === 'string' ? config.flanges : 'none'
  const arrow = config.arrow === 'end' || config.arrow === 'start' ? config.arrow : 'none'
  const arrowSize = arrow === 'none' ? 0 : Math.round(thickness * 1.6)
  const flangePositions =
    flanges === 'both' ? [0.12, 0.88] : flanges === 'center' ? [0.5] : flanges === 'thirds' ? [0.33, 0.66] : []
  const gradient = `linear-gradient(${vertical ? '90deg' : '180deg'}, ${pipeShades(color)})`
  const flangeGradient = `linear-gradient(${vertical ? '90deg' : '180deg'}, ${pipeShades(text(config.flangeColor, '#1e5fae'))})`
  const bodyStart = arrow === 'start' ? arrowSize - 2 : 0
  const bodyEnd = arrow === 'end' ? arrowSize - 2 : 0
  const along = (start: number, end: number) => (vertical ? { top: start, bottom: end } : { left: start, right: end })
  return (
    <div className="relative h-full w-full" aria-hidden="true">
      <div
        className="absolute overflow-hidden rounded-full shadow-[0_2px_3px_rgba(15,23,42,0.25)]"
        style={{
          ...along(bodyStart, bodyEnd),
          ...(vertical
            ? { left: (cross - thickness) / 2, width: thickness }
            : { top: (cross - thickness) / 2, height: thickness }),
          background: gradient,
        }}
      >
        {flowing && (
          <div
            className="hmi-pipe-flow absolute inset-0 opacity-45"
            style={{
              backgroundImage: `repeating-linear-gradient(${vertical ? '180deg' : '90deg'}, transparent 0 14px, ${text(config.flowColor, '#e0f2fe')} 14px 22px)`,
              animationDirection: config.flowReverse === true ? 'reverse' : undefined,
            }}
            data-axis={vertical ? 'vertical' : 'horizontal'}
          />
        )}
      </div>
      {flangePositions.map((position) => {
        const flangeLength = Math.max(6, Math.round(thickness * 0.55))
        const flangeCross = Math.round(thickness * 1.5)
        const offset = Math.round(position * length - flangeLength / 2)
        return (
          <div
            key={position}
            className="absolute rounded-[3px] border border-slate-700/40"
            style={{
              ...(vertical
                ? { top: offset, height: flangeLength, left: (cross - flangeCross) / 2, width: flangeCross }
                : { left: offset, width: flangeLength, top: (cross - flangeCross) / 2, height: flangeCross }),
              background: flangeGradient,
            }}
          />
        )
      })}
      {arrow !== 'none' && (
        <div
          className="absolute"
          style={{
            ...(vertical
              ? {
                  left: (cross - arrowSize * 1.3) / 2,
                  width: arrowSize * 1.3,
                  height: arrowSize,
                  ...(arrow === 'end' ? { bottom: 0 } : { top: 0 }),
                }
              : {
                  top: (cross - arrowSize * 1.3) / 2,
                  height: arrowSize * 1.3,
                  width: arrowSize,
                  ...(arrow === 'end' ? { right: 0 } : { left: 0 }),
                }),
            background: gradient,
            clipPath: vertical
              ? arrow === 'end'
                ? 'polygon(0 0, 100% 0, 50% 100%)'
                : 'polygon(50% 0, 100% 100%, 0 100%)'
              : arrow === 'end'
                ? 'polygon(0 0, 100% 50%, 0 100%)'
                : 'polygon(100% 0, 0 50%, 100% 100%)',
          }}
        />
      )}
    </div>
  )
}
