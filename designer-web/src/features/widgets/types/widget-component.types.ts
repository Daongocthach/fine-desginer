import type { ComponentType } from 'react'
import type { ProjectLanguage } from '@/features/projects/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from './widget.types'

/** Value types a tag write accepts. */
export type TagWriteValue = number | boolean | string

/**
 * Writes a value to a tag. Writers resolve `true` on success and `false` on
 * failure (they report the error themselves); a `void` return counts as success.
 */
export type TagWriter = (tagId: string, value: TagWriteValue) => Promise<boolean> | void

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
  /**
   * Runtime only, set when the widget is a writable control with a WRITE/TWO_WAY
   * binding on `value`: writes a UI value to the bound tag (confirmation,
   * conversion and pending state included). Resolves `true` when the write succeeded.
   */
  onValueChange?: (value: unknown) => Promise<boolean>
  /** True while a write started through `onValueChange` is in progress. */
  writePending?: boolean
  /**
   * Runtime only, set when the widget has PART_CLICK actions: runs the chain
   * of the clicked part (a MODEL_3D part key).
   */
  onPartClick?: (partKey: string) => void
}

export type WidgetComponent = ComponentType<WidgetComponentProps>
