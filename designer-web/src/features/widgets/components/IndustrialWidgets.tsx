import { useTranslation } from 'react-i18next'
import { Cog, Fan, Flame, RadioTower, RotateCw, Wind, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import {
  ALARM_STATES,
  deviceActiveStates,
  formatWidgetNumber,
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

export function IndustrialWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const config = widget.config
  const Icon = equipmentIcons[type] ?? Cog
  // The bound main value wins, then the static `running` flag, then the static state.
  const source = value ?? config.running ?? config.state
  const running = isActiveState(source, deviceActiveStates(type))
  const alarm = isActiveState(config.alarm) || isAlarmState(source) || isAlarmState(config.state)
  const statusColor = alarm
    ? text(config.alarmColor, '#ef4444')
    : running
      ? text(config.runningColor, '#10b981')
      : text(config.stoppedColor, '#64748b')
  const color = text(config.color, statusColor)
  const hasCustomBadgeBg = typeof config.badgeBackground === 'string'
  const hasCustomBadgeColor = typeof config.badgeColor === 'string'
  const state = typeof source === 'string' ? source.trim() : ''
  const stateLabel = alarm
    ? t('widgets.states.alarm')
    : KNOWN_STATES.has(state.toLowerCase())
      ? t(`widgets.states.${state.toLowerCase()}`)
      : state && !NUMERIC_OR_BOOLEAN.test(state)
        ? state
        : t(running ? 'widgets.states.running' : 'widgets.states.stopped')

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg p-2 text-center shadow-xs"
      style={{ color }}
    >
      <Icon size={Math.min(widget.width, widget.height) * 0.42} />
      <strong className="truncate text-xs text-slate-800 dark:text-slate-200">
        {text(config.label, widget.name || t(`designer.palette.items.${type}`, { defaultValue: type }))}
      </strong>
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] uppercase font-semibold ${
          hasCustomBadgeBg ? '' : 'bg-slate-100 dark:bg-slate-800'
        }`}
        style={{
          background: hasCustomBadgeBg ? text(config.badgeBackground) : undefined,
          color: hasCustomBadgeColor ? text(config.badgeColor) : color,
        }}
      >
        {stateLabel}
      </span>
    </div>
  )
}

export function TankWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const current = typeof value === 'number' ? value : number(config.value, 60)
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const percent = max <= min ? 0 : Math.max(0, Math.min(100, ((current - min) / (max - min)) * 100))
  const label = text(config.label)
  const hasCustomTankBorder = typeof config.tankBorderColor === 'string'
  const hasCustomEmptyColor = typeof config.emptyColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'

  return (
    <div className="flex h-full w-full flex-col items-center gap-2">
      {label ? (
        <span
          className="max-w-full truncate text-xs font-medium text-slate-700 dark:text-slate-300"
          style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
        >
          {label}
        </span>
      ) : null}
      <div
        className={`relative min-h-0 w-3/4 flex-1 overflow-hidden rounded-b-2xl border-2 ${
          hasCustomTankBorder ? '' : 'border-slate-400 dark:border-slate-600'
        } ${hasCustomEmptyColor ? '' : 'bg-slate-100 dark:bg-slate-800'}`}
        style={{
          borderColor: hasCustomTankBorder ? text(config.tankBorderColor) : undefined,
          background: hasCustomEmptyColor ? text(config.emptyColor) : undefined,
        }}
      >
        <div
          className="absolute bottom-0 w-full transition-[height]"
          data-testid="tank-fill"
          style={{ height: `${percent}%`, backgroundColor: text(config.color, text(config.fillColor, '#38bdf8')) }}
        />
      </div>
      <strong
        className="text-xs font-mono text-slate-700 dark:text-slate-300"
        style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      >
        {formatWidgetNumber(current, config.decimals)}
        {text(config.unit, '%')}
      </strong>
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
          borderColor: text(config.borderColor, '#94a3b8'),
          background: isActiveState(config.flowing)
            ? `repeating-linear-gradient(${vertical ? '0deg' : '90deg'}, ${text(config.flowColor, '#38bdf8')} 0 10px, ${text(config.flowHighlightColor, '#bae6fd')} 10px 20px)`
            : text(config.color, '#94a3b8'),
        }}
      />
    </div>
  )
}
