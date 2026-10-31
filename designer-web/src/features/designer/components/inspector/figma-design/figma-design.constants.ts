import type { AutoLayoutConfig } from '../../../types/auto-layout.types'

/** Select value standing for "no font family" (Radix Select forbids an empty value). */
export const DEFAULT_FONT = '__default'

export const BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const

export const SHADOW_SIZES = ['none', 'sm', 'md', 'lg'] as const

/** Settings shown while `config.autoLayout` is not set. */
export const AUTO_LAYOUT_DISPLAY_DEFAULT: AutoLayoutConfig = {
  mode: 'flex',
  direction: 'row',
  align: 'start',
  justify: 'start',
  gap: 160,
  padding: 0,
  wrap: false,
}

/** Settings written when the user turns auto layout on. */
export const AUTO_LAYOUT_ENABLE_DEFAULT: AutoLayoutConfig = {
  mode: 'flex',
  direction: 'row',
  gap: 8,
  padding: 0,
  align: 'start',
  justify: 'start',
  wrap: false,
}
