import { DIAGONAL_ANGLES, type RotationSnapResult } from './smart-guides-types.utils'

/**
 * Snaps a rotation angle in degrees (clockwise) to standard cardinal (0°, 90°, 180°, 270°)
 * and diagonal (45°, 135°, 225°, 315°) angles with magnetic snapping threshold,
 * or 15° step snapping when Shift is pressed.
 */
export function calculateRotationSnap({
  rawAngle,
  shiftKey = false,
  snapThreshold = 5,
}: {
  rawAngle: number
  shiftKey?: boolean
  snapThreshold?: number
}): RotationSnapResult {
  // Normalize raw angle to [0, 360)
  const normalized = ((rawAngle % 360) + 360) % 360

  if (shiftKey) {
    // 15° increments when Shift is held
    const snapped = Math.round(normalized / 15) * 15
    const finalRot = ((snapped % 360) + 360) % 360
    const isCardinal = finalRot % 90 === 0
    const isDiagonal = finalRot % 45 === 0 && !isCardinal
    return {
      rotation: finalRot,
      snapped: true,
      guide: {
        id: `rot-shift-${finalRot}`,
        angle: finalRot,
        kind: isCardinal ? 'cardinal' : isDiagonal ? 'diagonal' : 'step',
        label: `${finalRot}°`,
      },
    }
  }

  // 1. Check Cardinal angles first (highest magnetic priority, 0, 90, 180, 270)
  for (const target of [0, 90, 180, 270, 360]) {
    const diff = Math.abs(normalized - target)
    if (diff <= snapThreshold || Math.abs(diff - 360) <= snapThreshold) {
      const angle = target === 360 ? 0 : target
      return {
        rotation: angle,
        snapped: true,
        guide: {
          id: `rot-cardinal-${angle}`,
          angle,
          kind: 'cardinal',
          label: `${angle}°`,
        },
      }
    }
  }

  // 2. Check Diagonal angles (45, 135, 225, 315)
  for (const target of DIAGONAL_ANGLES) {
    if (Math.abs(normalized - target) <= snapThreshold) {
      return {
        rotation: target,
        snapped: true,
        guide: {
          id: `rot-diagonal-${target}`,
          angle: target,
          kind: 'diagonal',
          label: `${target}°`,
        },
      }
    }
  }

  return {
    rotation: Math.round(normalized),
    snapped: false,
    guide: null,
  }
}
