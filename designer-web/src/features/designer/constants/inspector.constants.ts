/**
 * Look of an inline variable token (`{ + }`, `{Tag0001}`) in the inspector:
 * blue, underlined, slightly italic, clickable; a bit smaller and bolder than the text around it.
 */
export const TAG_TOKEN_CLASS_NAME =
  'cursor-pointer rounded-sm px-0.5 text-2xs font-semibold italic text-primary underline decoration-primary/60 underline-offset-2 transition-colors hover:bg-primary/10 hover:decoration-primary'

/** Font families offered by the typography section; `''` keeps the application font. */
export const INSPECTOR_FONT_FAMILIES = [
  { value: '', label: 'Default' },
  { value: 'Inter, system-ui, sans-serif', label: 'Inter' },
  { value: '"Be Vietnam Pro", system-ui, sans-serif', label: 'Be Vietnam Pro' },
  { value: 'Roboto, system-ui, sans-serif', label: 'Roboto' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: '"Segoe UI", system-ui, sans-serif', label: 'Segoe UI' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: 'ui-monospace, "JetBrains Mono", Consolas, monospace', label: 'Monospace' },
] as const

export const INSPECTOR_FONT_WEIGHTS = [300, 400, 500, 600, 700, 800] as const

export const INSPECTOR_FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 64, 72, 96] as const

/** Shadow presets applied by the widget wrapper (`config.shadowSize`). */
export const WIDGET_SHADOW_SIZES = ['none', 'sm', 'md', 'lg'] as const

/** Decimal places offered by the token "Format" menu; `null` keeps the raw value. */
export const TOKEN_DECIMAL_OPTIONS = [null, 0, 1, 2, 3] as const

/** Widget types that support the strictData toggle and sampleValue field in the inspector. */
export const STRICT_DATA_TYPES = ['NUMERIC_VALUE', 'ICON', 'PANEL', 'REALTIME_TREND', 'ALARM_LIST'] as const
