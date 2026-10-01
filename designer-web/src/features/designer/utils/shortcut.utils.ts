/** Modifier tokens of a shortcut; any other token is a key shown as written. */
export type ShortcutToken = 'mod' | 'shift' | 'alt' | (string & {})

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    ''
  return /mac|iphone|ipad|ipod/i.test(platform) || /Mac OS X/.test(navigator.userAgent)
}

const MAC_SYMBOLS: Record<string, string> = { mod: '⌘', shift: '⇧', alt: '⌥' }
const PC_NAMES: Record<string, string> = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt' }

/** "⌘⇧G" on macOS, "Ctrl+Shift+G" elsewhere. */
export function formatShortcut(tokens: readonly ShortcutToken[], mac = isMacPlatform()): string {
  if (mac) return tokens.map((token) => MAC_SYMBOLS[token] ?? token).join('')
  return tokens.map((token) => PC_NAMES[token] ?? token).join('+')
}
