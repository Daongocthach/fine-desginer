import type { ComponentType } from 'react'
import type { ProjectLanguage } from '@/features/projects/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from './widget.types'

/** Props every widget renderer receives, on the designer canvas as well as in preview and runtime. */
export interface WidgetComponentProps {
  widget: DesignerWidget
  /** Main bound value (see `resolveWidgetBindingValue`). */
  value?: unknown
  /** All bound values by widget property. */
  values?: Record<string, unknown>
  /** Raw snapshot of all tag readings for the project/screen. */
  tagSnapshot?: TagValueSnapshot
  /** ID of the project owning this screen and widget. */
  projectId?: string
  /** True in preview/runtime, where controls react to input. */
  runtime?: boolean
  locale?: string
  projectLanguages?: ProjectLanguage[]
  onLocaleChange?: (locale: string) => void
  onNavigate?: (screenId: string) => void
  onClosePopup?: () => void
}

export type WidgetComponent = ComponentType<WidgetComponentProps>
