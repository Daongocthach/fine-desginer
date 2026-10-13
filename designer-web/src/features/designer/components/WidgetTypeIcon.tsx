import { createElement } from 'react'
import type { LucideProps } from 'lucide-react'
import { widgetTypeIcon } from '../utils/widget-display.utils'

/** Palette icon of a widget type (layers, inspector header). */
export function WidgetTypeIcon({ type, ...props }: LucideProps & { type: string }) {
  return createElement(widgetTypeIcon(type), props)
}
