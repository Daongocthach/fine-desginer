export const MIN_SHRINK_FONT_SIZE = 8

export interface ShrinkCalculationParams {
  configuredFontSize: number
  currentFontSize: number
  textWidth: number
  textHeight: number
  boxWidth: number
  boxHeight: number
  minFontSize?: number
}

/**
 * Calculates a reduced font size so text fits within its box bounds:
 * - Single line (proportional width & height constraint)
 * - Never larger than the configured font size
 * - Never smaller than sensible minimum (default 8px, or configuredFontSize if smaller)
 */
export function calculateShrunkFontSize({
  configuredFontSize,
  currentFontSize,
  textWidth,
  textHeight,
  boxWidth,
  boxHeight,
  minFontSize = MIN_SHRINK_FONT_SIZE,
}: ShrinkCalculationParams): number {
  if (configuredFontSize <= 0) return configuredFontSize
  const lowerBound = Math.min(configuredFontSize, Math.max(1, minFontSize))

  if (boxWidth <= 0 || boxHeight <= 0 || textWidth <= 0 || textHeight <= 0 || currentFontSize <= 0) {
    return configuredFontSize
  }

  // Estimate full dimensions at configured font size
  const fontRatio = configuredFontSize / currentFontSize
  const estimatedFullWidth = textWidth * fontRatio
  const estimatedFullHeight = textHeight * fontRatio

  const scaleX = boxWidth / estimatedFullWidth
  const scaleY = boxHeight / estimatedFullHeight
  const scale = Math.min(scaleX, scaleY)

  // Cap at 1 so font size never exceeds configuredFontSize
  const clampedScale = Math.min(1, scale)
  const target = Math.floor(configuredFontSize * clampedScale)

  return Math.max(lowerBound, Math.min(configuredFontSize, target))
}
