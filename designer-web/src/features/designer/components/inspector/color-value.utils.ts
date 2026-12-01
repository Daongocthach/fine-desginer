import { isGradientPaint, paintFallbackColor } from '@/common/utils/color-paint.utils'

/**
 * A colour with opacity is stored as `#RRGGBBAA` (valid CSS); `transparent` is a fully
 * transparent colour. These helpers split and join that value for the colour control.
 */

export function splitColor(value: string): { hex: string; alpha: number } {
  const raw = isGradientPaint(value) ? paintFallbackColor(value, '#000000') : value.trim()
  if (raw === 'transparent') return { hex: '#FFFFFF', alpha: 0 }
  const short = /^#([0-9a-f]{3})$/i.exec(raw)
  if (short) return { hex: `#${short[1].replace(/./g, (c) => c + c)}`.toUpperCase(), alpha: 1 }
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(raw)
  if (long) return { hex: `#${long[1]}`.toUpperCase(), alpha: long[2] ? parseInt(long[2], 16) / 255 : 1 }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(raw)
  if (rgba) {
    const hex = rgba
      .slice(1, 4)
      .map((part) =>
        Math.max(0, Math.min(255, Number(part)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
    return {
      hex: `#${hex}`.toUpperCase(),
      alpha: rgba[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(rgba[4]))),
    }
  }
  return { hex: '#000000', alpha: 1 }
}

export function joinColor(hex: string, alpha: number): string {
  if (alpha >= 1) return hex
  if (alpha <= 0) return 'transparent'
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`.toUpperCase()
}
