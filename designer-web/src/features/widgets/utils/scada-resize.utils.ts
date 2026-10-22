import type { WidgetConfig } from '../types'

export const SCADA_RESIZE_MODES = ['keepRatio', 'free'] as const
/** `keepRatio`: corner handles keep the proportions; `free`: any size, the drawing stretches with the frame. */
export type ScadaResizeMode = (typeof SCADA_RESIZE_MODES)[number]

export const RESIZE_MODE_KEY = 'scadaResizeMode'

/** Whether the drawing fills the whole frame like a rectangle (every mode but `keepRatio`). */
export function scadaFillsFrame(config: WidgetConfig): boolean {
  return scadaResizeModeOf(config) !== 'keepRatio'
}

export function scadaResizeModeOf(config: WidgetConfig): ScadaResizeMode | undefined {
  const mode = config[RESIZE_MODE_KEY]
  return SCADA_RESIZE_MODES.find((candidate) => candidate === mode)
}
