import { createContext, useContext, type ReactNode } from 'react'
import type { DesignerWidget } from '../types'

export interface RepeaterItemRenderArgs {
  /** Template widgets of one item, positioned in the item cell. */
  widgets: DesignerWidget[]
  width: number
  height: number
  key: string
}

/**
 * What a REPEATER needs from the canvas drawing it. The design canvas gives
 * the template only (its children stay editable widgets of the canvas); the
 * runtime/preview canvas also renders each item as a nested interactive canvas
 * and leaves the template children out of its own widget list.
 */
export interface RepeaterHostValue {
  /** Template widgets of a repeater (its nested widgets, in document order). */
  templateOf: (repeaterId: string) => DesignerWidget[]
  /** Runtime and preview: renders one item. Absent on the design canvas. */
  renderItem?: (args: RepeaterItemRenderArgs) => ReactNode
}

export const RepeaterHostContext = createContext<RepeaterHostValue | null>(null)

/** Null where nothing draws repeaters (thumbnails, isolated renders): the repeater shows its frame only. */
export function useRepeaterHost(): RepeaterHostValue | null {
  return useContext(RepeaterHostContext)
}
