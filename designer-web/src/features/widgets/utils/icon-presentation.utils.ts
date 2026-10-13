import type { DesignerWidget, WidgetConfig } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { ALARM_STATES, isActiveState, widgetText } from './widget-values.utils'
import { bindingDataState } from './data-state.utils'

/** Generic data-driven icon presentation; independent of equipment types. */
export function resolveIconConfig(
  config: WidgetConfig,
  bound: Record<string, unknown>,
  widget: DesignerWidget,
  snapshot?: TagValueSnapshot,
  allowSamples = false,
): WidgetConfig {
  const result = { ...config }
  if (typeof config.iconLevelProperty === 'string') {
    const state = config.strictData === true ? bindingDataState(widget, config.iconLevelProperty, snapshot) : 'good'
    const level =
      state === 'good' || state === 'uncertain'
        ? config[config.iconLevelProperty]
        : state === 'unbound' && allowSamples
          ? config.sampleValue
          : undefined
    result.scadaLevel = level ?? config.min ?? config.scadaLevelMin ?? 0
    result.scadaLevelMin = config.min ?? config.scadaLevelMin
    result.scadaLevelMax = config.max ?? config.scadaLevelMax
    const colorKey = config.iconLevelColorProperty
    if (typeof colorKey === 'string' && typeof config[colorKey] === 'string') result.scadaLevelColor = config[colorKey]
    result.iconDisplayValue = level
  }
  if (config.iconStatusEnabled !== true) return result
  const property = widgetText(config.iconStatusProperty, 'state')
  const keys = [property, 'running', 'open', 'state', 'value']
  const boundKey = keys.find((key) => key in bound)
  const staticKey = keys.find((key) => config[key] !== undefined)
  const sourceKey = boundKey ?? staticKey ?? property
  const strict = config.strictData === true
  const quality = strict ? bindingDataState(widget, sourceKey, snapshot) : 'good'
  const usable = quality === 'good' || quality === 'uncertain'
  const source =
    strict && !usable ? (quality === 'unbound' && allowSamples ? config.sampleValue : undefined) : config[sourceKey]
  const alarmString = typeof source === 'string' && ALARM_STATES.includes(source.trim().toLowerCase())
  const alarm = isActiveState(config.alarm) || alarmString
  const activeStates = Array.isArray(config.iconStatusActiveStates)
    ? config.iconStatusActiveStates.filter((state): state is string => typeof state === 'string')
    : undefined
  const active = isActiveState(source, activeStates)
  const state = alarm ? 'alarm' : source === undefined && strict ? 'noData' : active ? 'running' : 'stopped'
  const color =
    state === 'alarm'
      ? widgetText(config.alarmColor, '#ef4444')
      : state === 'noData'
        ? widgetText(config.noDataColor, '#94a3b8')
        : active
          ? widgetText(
              property === 'flowing' ? (config.flowColor ?? config.runningColor) : config.runningColor,
              '#22c55e',
            )
          : widgetText(property === 'flowing' ? (config.color ?? config.stoppedColor) : config.stoppedColor, '#64748b')
  // A bound color is explicit; a pipe's static color represents its stopped color.
  result.color =
    typeof bound.color === 'string' ? bound.color : property === 'flowing' ? color : widgetText(config.color, color)
  result.iconResolvedState = state
  if (
    !alarm &&
    typeof source === 'string' &&
    ['running', 'stopped', 'standby', 'open', 'closed', 'on', 'off', 'normal'].includes(source.toLowerCase())
  ) {
    result.iconResolvedState = source.toLowerCase()
  }
  if (
    !alarm &&
    typeof source === 'string' &&
    source &&
    !/^(true|false|[-+]?\d+(\.\d+)?)$/i.test(source) &&
    !['running', 'stopped', 'standby', 'open', 'closed', 'on', 'off', 'normal'].includes(source.toLowerCase())
  )
    result.iconResolvedLabel = source
  if (config.symbols && typeof config.symbols === 'object') {
    const symbols = config.symbols as Record<string, unknown>
    const symbol = symbols[alarm ? 'fault' : active ? 'running' : 'stopped']
    if (typeof symbol === 'string') {
      result.iconSet = 'scada'
      result.symbol = symbol
    }
  }
  return result
}
