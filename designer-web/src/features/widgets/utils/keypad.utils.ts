/** Keypad setting of a numeric input: `auto` (touch screens), `always` or `never`. */
export function usesKeypad(setting: unknown): boolean {
  if (setting === 'always') return true
  if (setting === 'never') return false
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false
}
