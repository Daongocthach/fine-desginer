import type { WidgetConfig } from '../types'
import { SCADA_ZONE_CONFIG_KEYS } from './scada-svg.utils'
import { scadaSymbolHeight, scadaSymbolZones } from './scada-symbols.utils'
import { supportsScadaLevel } from './scada-tank-level.utils'

export interface ScadaFrame {
  x: number
  y: number
  width: number
  height: number
}

/** Size and config of a SCADA symbol that is inserted into the screen. */
export function scadaInsertDefaults(
  symbolId: string,
  width = 120,
): { size: { width: number; height: number }; config: WidgetConfig } {
  const config: WidgetConfig = { iconSet: 'scada', symbol: symbolId }
  // A new tank comes with its level on (value, min–max, liquid in the body), ready to bind.
  if (supportsScadaLevel(symbolId))
    Object.assign(config, { scadaLevel: 50, scadaLevelMin: 0, scadaLevelMax: 100, scadaLevelBody: true })
  // Symbols resize like a rectangle: a side handle changes one dimension and the drawing stretches with it.
  return { size: { width, height: scadaSymbolHeight(symbolId, width) }, config }
}

/**
 * Config and frame of a widget whose symbol is replaced. Zone colors stay only where the new
 * symbol supports them; what does not fit is dropped.
 */
export function replaceScadaSymbol(
  widget: ScadaFrame & { config: WidgetConfig },
  symbolId: string,
): { config: WidgetConfig; frame: ScadaFrame } {
  const next: WidgetConfig = { ...widget.config, iconSet: 'scada', symbol: symbolId }
  const zones = new Set(scadaSymbolZones(symbolId))
  for (const [zone, key] of Object.entries(SCADA_ZONE_CONFIG_KEYS)) {
    if (!zones.has(zone as never)) delete next[key]
  }
  return {
    config: next,
    frame: { x: widget.x, y: widget.y, width: widget.width, height: scadaSymbolHeight(symbolId, widget.width) },
  }
}
