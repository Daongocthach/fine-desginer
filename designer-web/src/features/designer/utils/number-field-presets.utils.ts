/** Suggestions only: selecting one uses the field's existing commit/clamp path. */
export function numberFieldPresets(unit?: string, prefix?: unknown): readonly number[] {
  if (unit === '%') return [0, 25, 50, 75, 100, 120, 150, 200, 300, 400]
  if (prefix === 'X' || prefix === 'Y') return [-100, -50, 0, 8, 16, 24, 32, 64, 100, 200]
  if (prefix === 'W' || prefix === 'H') return [16, 24, 32, 48, 64, 100, 160, 240, 320, 480, 640]
  return [0, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 100]
}
