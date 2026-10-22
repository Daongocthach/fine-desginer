import type { ScadaZoneColors } from '../utils/scada-svg.utils'

/**
 * Color zones of every multi-color SCADA symbol and the original color of each zone.
 * Generated from the SVG files: UPDATE_SCADA_ZONES=1 npx vitest run src/features/widgets/utils/scada-svg.utils.test.ts
 * (the test below fails when the table and the files differ).
 */
export const SCADA_SYMBOL_ZONES: Readonly<Record<string, ScadaZoneColors>> = {
  'template-motor': { primary: '#16a34a', secondary: '#94a3b8', outline: '#94a3b8' },
  'template-motor-pump': { primary: '#16a34a', secondary: '#cbd5e1', outline: '#090d16' },
  'template-raw-water-basin': { primary: '#0f172a', secondary: '#94a3b8', outline: '#020617' },
  'template-valve': { primary: '#16a34a', secondary: '#f1f5f9' },
  'template-water-tank': { primary: '#1e293b', secondary: '#94a3b8', outline: '#94a3b8' },
}
