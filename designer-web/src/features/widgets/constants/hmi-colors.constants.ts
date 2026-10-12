/**
 * Colours of the HMI theme as hex values. They mirror the `--hmi-*` tokens of
 * `styles/globals.css`. Renderers and the inspector use the same constants for
 * "the colour drawn while none is set", so the colour a field shows is the
 * colour the widget draws. Status colours are unified across all widgets.
 */
export const HMI_COLORS = {
  accent: '#2563eb',
  /** Default text of widgets (`--hmi-text`). */
  text: '#0f172a',
  neutral: '#94a3b8',
  ok: '#22c55e',
  warn: '#f59e0b',
  bad: '#ef4444',
} as const

export type HmiStatus = 'ok' | 'warn' | 'bad' | 'neutral'

/** Colour of a status; `overrides` holds the widget's own config colours (e.g. `alarmColor`). */
export function statusColor(status: HmiStatus, override?: unknown): string {
  if (typeof override === 'string' && override) return override
  return status === 'neutral' ? HMI_COLORS.neutral : HMI_COLORS[status]
}
