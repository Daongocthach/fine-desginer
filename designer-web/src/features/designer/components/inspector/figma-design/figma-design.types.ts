import type { ReactNode } from 'react'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import type { TextStyle } from '@/features/widgets/utils/text-style.utils'

export interface PositionSectionProps {
  advancedOnly?: boolean
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange?: (patch: WidgetConfig) => void
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

export interface DimensionsSectionProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export interface AutoLayoutSectionProps {
  widget: DesignerWidget
  widgets?: readonly DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export interface AppearanceSectionProps {
  widget: DesignerWidget
  onChange?: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  /** Corner radius row; `false` hides it. `fallback` is the radius the widget draws while unset. */
  radius?: false | { fallback: number }
  /** Opacity row of the whole widget; `false` hides it. */
  opacity?: false
}

export interface TypographySectionProps {
  /** Config holding the text style keys (a widget config or a table cell override). */
  config: WidgetConfig
  onConfigChange: (patch: WidgetConfig) => void
  /**
   * `full` is a text box (TEXT, table cells): family, weight, size, spacing, alignment, decoration.
   * `basic` is a control or display widget: family, weight, size, colour, optional alignment, italic.
   */
  capabilities?: 'full' | 'basic'
  /** Values used when a key is not set (table defaults for cells). */
  fallback?: Partial<TextStyle>
  id?: string
  /** Section title (default: Typography), e.g. to tell a column style from a header style. */
  title?: string
  /** `full`: hides the horizontal alignment row (a table column aligns all its cells at once). */
  hideAlign?: boolean
  /** `full`: one-click text styles (`<StylePresets />`), shown first in Advanced. */
  presets?: ReactNode
  /** `basic`: config key of the text colour (`textColor` for most widgets). */
  colorKey?: string
  /** `basic`: colour the widget draws while the key is not set. */
  colorFallback?: string
  /** `basic`: font size the widget draws while the key is not set. */
  sizeFallback?: number
  /** `basic`: shows the horizontal alignment row. */
  align?: boolean
}

export interface FillSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
  /** Colour the widget draws while no fill is set (default: transparent). */
  unsetColor?: string
}

export interface StrokeSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

export interface EffectsSectionProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}
