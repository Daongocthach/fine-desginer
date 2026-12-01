import type * as React from 'react'
import { isGradientPaint, paintFallbackColor } from '@/common/utils/color-paint.utils'

export interface ParsedColor {
  /** 6-digit lowercase hex string with #, e.g. '#ffffff' */
  hex: string
  /** Alpha percentage, integer 0 to 100 */
  alpha: number
  /** True if the input explicitly had alpha / transparency */
  hasAlpha: boolean
}

/** CSS background pattern for showing transparency. */
export const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage: 'repeating-conic-gradient(rgba(148, 163, 184, 0.35) 0% 25%, transparent 0% 50%)',
  backgroundSize: '8px 8px',
}

/** Curated SCADA & UI palette colors. */
export const DEFAULT_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Transparent', value: 'transparent' },
  { label: 'Black', value: '#000000' },
  { label: 'White', value: '#ffffff' },
  { label: 'Slate 900', value: '#0f172a' },
  { label: 'Slate 700', value: '#334155' },
  { label: 'Slate 500', value: '#64748b' },
  { label: 'Slate 300', value: '#cbd5e1' },
  { label: 'Red / Danger', value: '#ef4444' },
  { label: 'Amber / Warning', value: '#f59e0b' },
  { label: 'Green / Success', value: '#10b981' },
  { label: 'Sky / Water', value: '#0284c7' },
  { label: 'Blue / Primary', value: '#2563eb' },
  { label: 'Purple', value: '#8b5cf6' },
  { label: 'Rose', value: '#f43f5e' },
]

/** Quick opacity buttons in percentage. */
export const OPACITY_PRESETS = [0, 25, 50, 75, 100] as const

/** Parses hex, rgb, rgba, or transparent into 6-digit hex + 0-100 alpha. */
export function parseColor(value: string | undefined | null, fallback = '#ffffff'): ParsedColor {
  if (!value) {
    return { hex: cleanHex(fallback), alpha: 100, hasAlpha: false }
  }
  if (isGradientPaint(value)) {
    return parseColor(paintFallbackColor(value, fallback), fallback)
  }
  const trimmed = value.trim().toLowerCase()

  if (trimmed === 'transparent') {
    return { hex: '#000000', alpha: 0, hasAlpha: true }
  }

  // 8-digit hex: #rrggbbaa
  const hex8 = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(trimmed)
  if (hex8) {
    const hex = `#${hex8[1].toLowerCase()}`
    const alpha = Math.round((parseInt(hex8[2], 16) / 255) * 100)
    return { hex, alpha, hasAlpha: true }
  }

  // 6-digit hex: #rrggbb
  const hex6 = /^#([0-9a-f]{6})$/i.exec(trimmed)
  if (hex6) {
    return { hex: trimmed, alpha: 100, hasAlpha: false }
  }

  // 4-digit hex: #rgba
  const hex4 = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed)
  if (hex4) {
    const hex = `#${hex4[1]}${hex4[1]}${hex4[2]}${hex4[2]}${hex4[3]}${hex4[3]}`.toLowerCase()
    const alpha = Math.round((parseInt(`${hex4[4]}${hex4[4]}`, 16) / 255) * 100)
    return { hex, alpha, hasAlpha: true }
  }

  // 3-digit hex: #rgb
  const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed)
  if (hex3) {
    return {
      hex: `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`.toLowerCase(),
      alpha: 100,
      hasAlpha: false,
    }
  }

  // rgb / rgba: rgb(r, g, b), rgba(r, g, b, a), rgb(r g b / a)
  const rgbMatch = /^(?:rgba?)\s*\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(
    trimmed,
  )
  if (rgbMatch) {
    const r = Math.max(0, Math.min(255, parseInt(rgbMatch[1], 10)))
    const g = Math.max(0, Math.min(255, parseInt(rgbMatch[2], 10)))
    const b = Math.max(0, Math.min(255, parseInt(rgbMatch[3], 10)))
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`

    const rawAlpha = rgbMatch[4]
    if (rawAlpha !== undefined) {
      const parsedVal = rawAlpha.endsWith('%')
        ? parseFloat(rawAlpha)
        : parseFloat(rawAlpha) <= 1
          ? parseFloat(rawAlpha) * 100
          : parseFloat(rawAlpha)
      const alpha = Math.max(0, Math.min(100, Math.round(parsedVal)))
      return { hex, alpha, hasAlpha: true }
    }
    return { hex, alpha: 100, hasAlpha: false }
  }

  return { hex: cleanHex(fallback), alpha: 100, hasAlpha: false }
}

/** Formats a 6-digit hex and an alpha percentage into `#rrggbb` (if 100%) or `#rrggbbaa` (if < 100%). */
export function formatColor(hex: string, alpha: number): string {
  const clean = cleanHex(hex)
  const clampedAlpha = Math.max(0, Math.min(100, Math.round(alpha)))

  if (clampedAlpha >= 100) {
    return clean
  }

  const aHex = Math.round((clampedAlpha / 100) * 255)
    .toString(16)
    .padStart(2, '0')
  return `${clean}${aHex}`
}

/** Converts a color value to `#rrggbb` for native color pickers. */
export function toPickerHex(value: string | undefined | null, fallback = '#ffffff'): string {
  return parseColor(value, fallback).hex
}

/** Helper to ensure clean `#rrggbb` hex string. */
function cleanHex(hex: string): string {
  const trimmed = hex.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return '#ffffff'
}
