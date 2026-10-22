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

export interface AvatarColor {
  bg: string
  text: string
  border: string
}

const AVATAR_COLORS: readonly AvatarColor[] = [
  { bg: 'bg-purple-600', text: 'text-white', border: 'border-purple-700/50 dark:border-purple-500/50' },
  { bg: 'bg-blue-600', text: 'text-white', border: 'border-blue-700/50 dark:border-blue-500/50' },
  { bg: 'bg-amber-600', text: 'text-white', border: 'border-amber-700/50 dark:border-amber-500/50' },
  { bg: 'bg-sky-600', text: 'text-white', border: 'border-sky-700/50 dark:border-sky-500/50' },
  { bg: 'bg-indigo-600', text: 'text-white', border: 'border-indigo-700/50 dark:border-indigo-500/50' },
  { bg: 'bg-emerald-600', text: 'text-white', border: 'border-emerald-700/50 dark:border-emerald-500/50' },
]

/** Stable avatar color derived from the initials. */
export function getAvatarColor(initials: string): AvatarColor {
  const charCode = (initials.charCodeAt(0) || 0) + (initials.charCodeAt(1) || 0)
  return AVATAR_COLORS[charCode % AVATAR_COLORS.length]
}
