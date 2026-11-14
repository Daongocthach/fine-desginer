/** A CSS color split for a hex color pill: `#RRGGBB` plus opacity 0–1. */
export interface AlphaColor {
  hex: string
  alpha: number
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const channel = (value: number) =>
  Math.round(Math.max(0, Math.min(255, value)))
    .toString(16)
    .padStart(2, '0')

/** Hex (#rgb, #rrggbb, #rrggbbaa), rgb() or rgba() → hex + alpha; anything else → undefined. */
export function parseAlphaColor(color: string | undefined): AlphaColor | undefined {
  const value = color?.trim() ?? ''
  if (value.toLowerCase() === 'transparent') return { hex: '#000000', alpha: 0 }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
    const alpha = full.length === 8 ? parseInt(full.slice(6), 16) / 255 : 1
    return { hex: `#${full.slice(0, 6).toUpperCase()}`, alpha: Math.round(alpha * 100) / 100 }
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/i.exec(value)
  if (!rgb) return undefined
  const [r, g, b] = rgb.slice(1, 4).map(Number)
  const rawAlpha = rgb[4]
  const alpha =
    rawAlpha === undefined ? 1 : rawAlpha.endsWith('%') ? Number(rawAlpha.slice(0, -1)) / 100 : Number(rawAlpha)
  return { hex: `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase(), alpha: clamp01(alpha) }
}

/** `#RRGGBB` + alpha → the CSS color to store (`rgba(...)` unless fully opaque). */
export function formatAlphaColor({ hex, alpha }: AlphaColor): string {
  const parsed = parseAlphaColor(hex) ?? { hex: '#000000', alpha: 1 }
  const value = clamp01(alpha)
  if (value >= 1) return parsed.hex
  const n = parseInt(parsed.hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(value * 100) / 100})`
}
