import LinkedCodeWidget from '@/features/project-code/LinkedCodeWidget'
import { createElement, type ComponentType } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import {
  resolveWidgetBindingValue,
  resolveWidgetBindingValues,
  type TagValueSnapshot,
} from '@/features/designer/binding-values'
import { getWidgetComponent } from '../registry/widget-registry'

interface WidgetRendererProps {
  widget: DesignerWidget
  projectId?: string
  runtime?: boolean
  value?: unknown
  values?: TagValueSnapshot
  onNavigate?: (screenId: string) => void
}

export default function WidgetRenderer({ widget, value, values, onNavigate, projectId, runtime }: WidgetRendererProps) {
  if (widget.visible === false) return null
  const Component = getWidgetComponent(widget.type)
  const linked = widget.type.toUpperCase() === 'HTML' || widget.config.htmlAssetId || widget.config.scriptAssetId
  if (!Component && !linked) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-amber-500/60 bg-amber-500/10 p-2 text-center text-xs text-amber-200">
        Unsupported widget: {widget.type}
      </div>
    )
  }
  const boundValues = resolveWidgetBindingValues(widget, values)
  const resolvedValue = value ?? resolveWidgetBindingValue(widget, values)
  const renderContent = (text?: string) =>
    Component
      ? createElement(
          Component as ComponentType<{
            widget: DesignerWidget
            value?: unknown
            values?: Record<string, unknown>
            onNavigate?: (screenId: string) => void
          }>,
          {
            widget: text === undefined ? widget : { ...widget, config: { ...widget.config, text, label: text } },
            value: text ?? resolvedValue,
            values: text === undefined ? boundValues : { ...boundValues, text },
            onNavigate,
          },
        )
      : null
  const content = linked ? (
    <LinkedCodeWidget
      widget={widget}
      projectId={projectId}
      runtime={runtime}
      values={boundValues}
      onNavigate={onNavigate}
    >
      {renderContent}
    </LinkedCodeWidget>
  ) : (
    renderContent()
  )
  const config = widget.config
  return createElement(
    'div',
    {
      className: 'h-full w-full',
      style: {
        background: typeof config.background === 'string' ? config.background : undefined,
        borderColor: typeof config.borderColor === 'string' ? config.borderColor : undefined,
        borderStyle: typeof config.borderColor === 'string' ? 'solid' : undefined,
        borderWidth: typeof config.borderWidth === 'number' ? config.borderWidth : undefined,
        borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
        opacity: typeof config.opacity === 'number' ? config.opacity : undefined,
        overflow: 'hidden',
      },
    },
    content,
  )
}
