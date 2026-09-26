import LinkedCodeWidget from '@/features/project-code/LinkedCodeWidget'
import { WidgetLocaleContext } from '@/features/widgets/widget-locale'
import { createElement, type ComponentType, type KeyboardEvent } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import type { ProjectLanguage } from '@/features/projects/project-localization.types'
import { findClickNavigationAction } from '@/features/designer/widget-actions'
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
  locale?: string
  projectLanguages?: ProjectLanguage[]
  onLocaleChange?: (locale: string) => void
  value?: unknown
  values?: TagValueSnapshot
  onNavigate?: (screenId: string) => void
}

export default function WidgetRenderer({
  widget,
  value,
  values,
  onNavigate,
  projectId,
  runtime,
  locale,
  projectLanguages,
  onLocaleChange,
}: WidgetRendererProps) {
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
  const navigationAction = findClickNavigationAction(widget.actions)
  const navigationTarget = navigationAction?.target?.trim()
  const navigationEnabled = Boolean(runtime && navigationTarget && onNavigate)
  const legacyNavigationWidget = ['NAVIGATION_BUTTON', 'POPUP_BUTTON'].includes(widget.type.toUpperCase())
  const componentOnNavigate = navigationEnabled && legacyNavigationWidget ? () => undefined : onNavigate
  const executeClickNavigation = () => {
    if (navigationEnabled && navigationTarget) onNavigate?.(navigationTarget)
  }
  const renderContent = (text?: string) =>
    Component
      ? createElement(
          Component as ComponentType<{
            widget: DesignerWidget
            value?: unknown
            values?: Record<string, unknown>
            runtime?: boolean
            locale?: string
            projectLanguages?: ProjectLanguage[]
            onLocaleChange?: (locale: string) => void
            onNavigate?: (screenId: string) => void
          }>,
          {
            widget: text === undefined ? widget : { ...widget, config: { ...widget.config, text, label: text } },
            value: text ?? resolvedValue,
            values: text === undefined ? boundValues : { ...boundValues, text },
            runtime,
            locale,
            projectLanguages,
            onLocaleChange,
            onNavigate: componentOnNavigate,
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
      className: navigationEnabled
        ? 'h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
        : 'h-full w-full',
      role: navigationEnabled ? 'button' : undefined,
      tabIndex: navigationEnabled ? 0 : undefined,
      'aria-label': navigationEnabled ? `${widget.name || widget.type}: chuyển màn hình` : undefined,
      onClickCapture: navigationEnabled ? executeClickNavigation : undefined,
      onKeyDown: navigationEnabled
        ? (event: KeyboardEvent<HTMLDivElement>) => {
            if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
            event.preventDefault()
            executeClickNavigation()
          }
        : undefined,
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
    createElement(WidgetLocaleContext.Provider, { value: locale }, content),
  )
}
