import { Cog, Fan, Flame, RadioTower, RotateCw, Wind, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { WidgetComponentProps } from '../registry/widget-registry'
import { widgetNumber as number, widgetText as text } from './widget-values'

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

export function IndustrialWidget({ widget }: WidgetComponentProps) {
  const type = widget.type.toUpperCase()
  const config = widget.config
  const Icon = equipmentIcons[type] ?? Cog
  const running =
    config.running === true || config.state === 'running' || config.state === 'open' || config.state === 'on'
  const alarm = config.alarm === true
  const color = alarm
    ? text(config.alarmColor, '#ef4444')
    : running
      ? text(config.runningColor, '#10b981')
      : text(config.stoppedColor, '#64748b')
  const hasCustomBadgeBg = typeof config.badgeBackground === 'string'
  const hasCustomBadgeColor = typeof config.badgeColor === 'string'

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg p-2 text-center shadow-xs"
      style={{ color }}
    >
      <Icon size={Math.min(widget.width, widget.height) * 0.42} />
      <strong className="truncate text-xs text-slate-800 dark:text-slate-200">
        {text(config.label, widget.name || type)}
      </strong>
      <span
        className={`rounded-full px-2 py-0.5 text-[9px] uppercase font-semibold ${
          hasCustomBadgeBg ? '' : 'bg-slate-100 dark:bg-slate-800'
        }`}
        style={{
          background: hasCustomBadgeBg ? text(config.badgeBackground) : undefined,
          color: hasCustomBadgeColor ? text(config.badgeColor) : color,
        }}
      >
        {text(config.state, running ? 'running' : 'stopped')}
      </span>
    </div>
  )
}

export function TankWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const value = Math.max(0, Math.min(100, number(config.value, 60)))
  const hasCustomTankBorder = typeof config.tankBorderColor === 'string'
  const hasCustomEmptyColor = typeof config.emptyColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'

  return (
    <div className="flex h-full w-full flex-col items-center gap-2">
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
          style={{ height: `${value}%`, backgroundColor: text(config.fillColor, '#38bdf8') }}
        />
      </div>
      <strong
        className="text-xs font-mono text-slate-700 dark:text-slate-300"
        style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      >
        {value}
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
          background: config.flowing
            ? `repeating-linear-gradient(${vertical ? '0deg' : '90deg'}, ${text(config.flowColor, '#38bdf8')} 0 10px, ${text(config.flowHighlightColor, '#bae6fd')} 10px 20px)`
            : text(config.color, '#94a3b8'),
        }}
      />
    </div>
  )
}
