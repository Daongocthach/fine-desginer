import type { WidgetConfig } from '../types'
import {
  PIPE_CAP_SIZE_KEY,
  PIPE_OUTLINE_WIDTH_KEY,
  PIPE_THICKNESS_KEY,
  RESIZE_MODE_KEY,
  isStretchSymbol,
  pipeAxisKey,
  pipeFrameForGeometry,
  resolvePipeGeometry,
  scadaResizeModeOf,
  scadaStretchSpec,
} from './scada-stretch.utils'
import { SCADA_ZONE_CONFIG_KEYS } from './scada-svg.utils'
import { scadaSymbol, scadaSymbolHeight, scadaSymbolZones } from './scada-symbols.utils'
import { supportsScadaLevel } from './scada-tank-level.utils'

export interface ScadaFrame {
  x: number
  y: number
  width: number
  height: number
}

/** Scale at which a new smart-resize pipe is inserted (viewBox units → px). */
const NEW_PIPE_SCALE = 0.4

/** Size and config of a SCADA symbol that is inserted into the screen. */
export function scadaInsertDefaults(
  symbolId: string,
  width = 120,
): { size: { width: number; height: number }; config: WidgetConfig } {
  const spec = scadaStretchSpec(symbolId)
  if (spec) {
    const symbol = scadaSymbol(symbolId)
    const thickness = Math.round(spec.bodyThickness * NEW_PIPE_SCALE)
    const capSize = Math.round(spec.endSize * NEW_PIPE_SCALE)
    const length = Math.round(spec.axisLength * 0.6)
    const geometry = { thickness, capSize, outlineWidth: 1.5 }
    const frame = pipeFrameForGeometry(spec, geometry, {
      x: 0,
      y: 0,
      width: spec.orientation === 'horizontal' ? length : 0,
      height: spec.orientation === 'horizontal' ? 0 : length,
    })
    return {
      size: { width: Math.max(1, frame.width || length), height: Math.max(1, frame.height || length) },
      config: {
        iconSet: 'scada',
        symbol: symbol?.id ?? symbolId,
        [RESIZE_MODE_KEY]: 'stretch',
        [PIPE_THICKNESS_KEY]: thickness,
        [PIPE_CAP_SIZE_KEY]: capSize,
      },
    }
  }
  const config: WidgetConfig = { iconSet: 'scada', symbol: symbolId }
  // A new tank comes with its level on (value, min–max, liquid in the body), ready to bind.
  if (supportsScadaLevel(symbolId))
    Object.assign(config, { scadaLevel: 50, scadaLevelMin: 0, scadaLevelMax: 100, scadaLevelBody: true })
  // Symbols resize like a rectangle: a side handle changes one dimension and the drawing stretches with it.
  return { size: { width, height: scadaSymbolHeight(symbolId, width) }, config }
}

/**
 * Switches a symbol widget to smart resize: thickness and connector size are taken from the way
 * the symbol is drawn now, so the pipe does not change its look; the long side keeps its length.
 */
export function enableScadaStretch(widget: ScadaFrame & { config: WidgetConfig }): {
  frame: ScadaFrame
  config: WidgetConfig
} | null {
  const spec = scadaStretchSpec(widget.config.symbol)
  const symbol = scadaSymbol(widget.config.symbol)
  if (!spec || !symbol) return null
  const geometry = resolvePipeGeometry(spec, {}, widget, symbol)
  const thickness = Math.round(geometry.thickness * 10) / 10
  const capSize = Math.round(geometry.capSize * 10) / 10
  const frame = pipeFrameForGeometry(spec, { ...geometry, thickness, capSize }, widget)
  return {
    frame,
    config: {
      ...widget.config,
      [RESIZE_MODE_KEY]: 'stretch',
      [PIPE_THICKNESS_KEY]: thickness,
      [PIPE_CAP_SIZE_KEY]: capSize,
    },
  }
}

/**
 * Config and frame of a widget whose symbol is replaced. Zone colors and resize settings stay
 * only where the new symbol supports them; what does not fit is dropped.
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
  const oldSpec = isStretchSymbol(widget.config) ? scadaStretchSpec(widget.config.symbol) : undefined
  const newSpec = scadaStretchSpec(symbolId)
  if (oldSpec && newSpec) {
    // Pipe to pipe: length, thickness and connectors carry over, also when the direction changes.
    const length = widget[pipeAxisKey(oldSpec)]
    const symbol = scadaSymbol(symbolId)
    const geometry = resolvePipeGeometry(newSpec, widget.config, widget, symbol ?? { width: 200, height: 200 })
    const horizontal = newSpec.orientation === 'horizontal'
    const centered: ScadaFrame = {
      x: widget.x + widget.width / 2 - (horizontal ? length : 0) / 2,
      y: widget.y + widget.height / 2 - (horizontal ? 0 : length) / 2,
      width: horizontal ? length : 0,
      height: horizontal ? 0 : length,
    }
    return { config: next, frame: pipeFrameForGeometry(newSpec, geometry, centered) }
  }
  delete next[PIPE_THICKNESS_KEY]
  delete next[PIPE_CAP_SIZE_KEY]
  delete next[PIPE_OUTLINE_WIDTH_KEY]
  // Smart resize needs a pipe; the symbol falls back to free resize.
  if (scadaResizeModeOf(widget.config) === 'stretch') next[RESIZE_MODE_KEY] = 'free'
  return {
    config: next,
    frame: { x: widget.x, y: widget.y, width: widget.width, height: scadaSymbolHeight(symbolId, widget.width) },
  }
}
