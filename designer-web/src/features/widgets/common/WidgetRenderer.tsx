import { createElement, type ComponentType } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import { getWidgetComponent } from '../registry/widget-registry'

interface WidgetRendererProps {
  widget: DesignerWidget
  value?: unknown
}

export default function WidgetRenderer({ widget, value }: WidgetRendererProps) {
  if (widget.visible === false) return null
  const Component = getWidgetComponent(widget.type)
  if (!Component) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-amber-500/60 bg-amber-500/10 p-2 text-center text-xs text-amber-200">
        Unsupported widget: {widget.type}
      </div>
    )
  }
  return createElement(Component as ComponentType<{ widget: DesignerWidget; value?: unknown }>, { widget, value })
}
