/** Smallest geometry step of the designer (px): positions and sizes keep one decimal. */
export const GEOMETRY_PRECISION = 0.1

/** Rounds to one decimal and drops float noise (0.30000000000000004 → 0.3). */
export function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10
}

/** Snaps to the grid when enabled, otherwise to the 0.1 px geometry step. */
export function snapValue(value: number, snapToGrid: boolean, gridSize: number): number {
  if (!snapToGrid || !(gridSize > 0)) return roundToTenth(value)
  return roundToTenth(Math.round(value / gridSize) * gridSize)
}
