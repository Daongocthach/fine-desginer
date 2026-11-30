import type { CSSProperties } from 'react'

/** Initials for an avatar: the first two letters of a single word, else the first and last word's initials. */
export function getInitials(name: string | null | undefined, fallback = '?'): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Single initial (e.g. 'N', 'C', 'P', 'M') for compact avatar circles. */
export function getSingleInitial(name: string | null | undefined, fallback = '?'): string {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return fallback
  return trimmed[0].toUpperCase()
}

/**
 * Per-user identity colours (data, not theme tokens): purple, blue, amber, sky, indigo, emerald.
 * Applied through inline style so each user keeps a stable hue in both themes.
 */
export const AVATAR_PALETTE = ['#9333ea', '#2563eb', '#f97316', '#0284c7', '#4f46e5', '#059669'] as const

/** Identity colour reserved for project owners. */
export const OWNER_AVATAR_COLOR = AVATAR_PALETTE[0]

/** Text colour drawn on top of an identity colour. */
const AVATAR_TEXT_COLOR = '#ffffff'

/** Stable identity colour (hex) derived from the initials. */
export function getAvatarHex(initials: string): string {
  const charCode = (initials.charCodeAt(0) || 0) + (initials.charCodeAt(1) || 0)
  return AVATAR_PALETTE[charCode % AVATAR_PALETTE.length]
}

/** Inline style for an avatar circle filled with the given identity colour. */
export function avatarColorStyle(backgroundColor: string): CSSProperties {
  return { backgroundColor, color: AVATAR_TEXT_COLOR }
}

/** Inline style for an avatar circle, coloured from the initials. */
export function getAvatarStyle(initials: string): CSSProperties {
  return avatarColorStyle(getAvatarHex(initials))
}
