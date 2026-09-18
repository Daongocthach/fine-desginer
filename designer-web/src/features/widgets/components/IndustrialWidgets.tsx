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
  const color = alarm ? '#ef4444' : running ? '#10b981' : '#64748b'
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-center shadow-sm"
      style={{ color }}
    >
      <Icon size={Math.min(widget.width, widget.height) * 0.42} />
      <strong className="truncate text-xs">{text(config.label, widget.name || type)}</strong>
      <span className="rounded-full bg-current/10 px-2 py-0.5 text-[9px] uppercase">
        {text(config.state, running ? 'running' : 'stopped')}
      </span>
    </div>
  )
}

export function TankWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const value = Math.max(0, Math.min(100, number(config.value, 60)))
  return (
    <div className="flex h-full w-full flex-col items-center gap-2">
      <div className="relative min-h-0 w-3/4 flex-1 overflow-hidden rounded-b-2xl border-2 border-slate-400 bg-slate-100">
        <div
          className="absolute bottom-0 w-full transition-[height]"
          style={{ height: `${value}%`, backgroundColor: text(config.fillColor, '#38bdf8') }}
        />
      </div>
      <strong className="text-xs text-slate-700">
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
        className={`${vertical ? 'h-full w-3' : 'h-3 w-full'} rounded-full border border-slate-400`}
        style={{
          background: config.flowing
            ? `repeating-linear-gradient(${vertical ? '0deg' : '90deg'}, #38bdf8 0 10px, #bae6fd 10px 20px)`
            : text(config.color, '#94a3b8'),
        }}
      />
    </div>
  )
}
