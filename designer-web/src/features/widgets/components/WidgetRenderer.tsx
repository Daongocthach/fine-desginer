import { LinkedCodeWidget } from '@/features/project-code/components/LinkedCodeWidget'
import { WidgetLocaleContext } from '../hooks/useWidgetLocale'
import { createElement, memo, type ComponentType, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectLanguage } from '@/features/projects/types'
import {
  findClickScreenAction,
  getWidgetActionName,
  WIDGET_ACTION_CLOSE_POPUP,
  WIDGET_ACTION_NAVIGATE_SCREEN,
  WIDGET_ACTION_OPEN_POPUP,
  WIDGET_ACTION_WRITE_TAG,
  writeTagActionValue,
  type WriteTagActionConfig,
} from '../utils/widget-actions.utils'
import { primaryBindingValue, resolveWidgetBindingValues, sameBoundTagValues } from '../utils/binding-values.utils'
import { widgetShadow } from '../utils/widget-values.utils'
import { getWidgetComponent } from './widget-registry'
import type { DesignerWidget } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'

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
  onOpenPopup?: (screenId: string) => void
  onClosePopup?: () => void
  /** Runtime only: writes a value to a tag (WRITE_TAG click actions). */
  onWriteTag?: (tagId: string, value: number | boolean | string) => void
}

function WidgetRendererComponent({
  widget,
  value,
  values,
  onNavigate,
  onOpenPopup,
  onClosePopup,
  onWriteTag,
  projectId,
  runtime,
  locale,
  projectLanguages,
  onLocaleChange,
}: WidgetRendererProps) {
  const { t } = useTranslation()
  if (widget.visible === false) return null
  const Component = getWidgetComponent(widget.type)
  const linked =
    widget.type.toUpperCase() === 'HTML' ||
    widget.config.htmlSource ||
    widget.config.htmlAssetId ||
    widget.config.scriptAssetId
  if (!Component && !linked) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-amber-500/60 bg-amber-500/10 p-2 text-center text-xs text-amber-200">
        {t('widgets.unsupported', { type: widget.type })}
      </div>
    )
  }
  const boundValues = resolveWidgetBindingValues(widget, values)
  // Resolved once; the primary value is picked from the same result.
  const resolvedValue = value ?? primaryBindingValue(boundValues)
  const clickAction = findClickScreenAction(widget.actions)
  const actionName = getWidgetActionName(clickAction)
  const actionTarget = clickAction?.target?.trim()
  const actionEnabled = Boolean(
    runtime &&
    widget.config.disabled !== true &&
    ((actionName === WIDGET_ACTION_NAVIGATE_SCREEN && actionTarget && onNavigate) ||
      (actionName === WIDGET_ACTION_OPEN_POPUP && actionTarget && onOpenPopup) ||
      (actionName === WIDGET_ACTION_CLOSE_POPUP && onClosePopup) ||
      (actionName === WIDGET_ACTION_WRITE_TAG && actionTarget && onWriteTag)),
  )
  const popupButton = widget.type.toUpperCase() === 'POPUP_BUTTON'
  const legacyNavigationWidget = ['NAVIGATION_BUTTON', 'POPUP_BUTTON'].includes(widget.type.toUpperCase())
  const componentOnNavigate =
    actionEnabled && legacyNavigationWidget ? () => undefined : popupButton ? onOpenPopup : onNavigate
  const executeClickAction = () => {
    if (actionName === WIDGET_ACTION_NAVIGATE_SCREEN && actionTarget) onNavigate?.(actionTarget)
    if (actionName === WIDGET_ACTION_OPEN_POPUP && actionTarget) onOpenPopup?.(actionTarget)
    if (actionName === WIDGET_ACTION_CLOSE_POPUP) onClosePopup?.()
    if (actionName === WIDGET_ACTION_WRITE_TAG && actionTarget) {
      const next = writeTagActionValue(
        clickAction?.config as WriteTagActionConfig | undefined,
        values?.[actionTarget]?.value,
      )
      if (next !== undefined) onWriteTag?.(actionTarget, next)
    }
  }
  const renderContent = (text?: string) =>
    Component
      ? createElement(
          Component as ComponentType<{
            widget: DesignerWidget
            value?: unknown
            values?: Record<string, unknown>
            tagSnapshot?: TagValueSnapshot
            projectId?: string
            runtime?: boolean
            locale?: string
            projectLanguages?: ProjectLanguage[]
            onLocaleChange?: (locale: string) => void
            onNavigate?: (screenId: string) => void
            onClosePopup?: () => void
          }>,
          {
            widget: text === undefined ? widget : { ...widget, config: { ...widget.config, text, label: text } },
            value: text ?? resolvedValue,
            values: text === undefined ? boundValues : { ...boundValues, text },
            tagSnapshot: values,
            projectId,
            runtime,
            locale,
            projectLanguages,
            onLocaleChange,
            onNavigate: componentOnNavigate,
            onClosePopup,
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
      className: actionEnabled
        ? 'h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
        : 'h-full w-full',
      role: actionEnabled ? 'button' : undefined,
      tabIndex: actionEnabled ? 0 : undefined,
      'aria-label': actionEnabled ? t('widgets.runAction', { name: widget.name || widget.type }) : undefined,
      onClickCapture: actionEnabled ? executeClickAction : undefined,
      onKeyDown: actionEnabled
        ? (event: KeyboardEvent<HTMLDivElement>) => {
            if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
            event.preventDefault()
            executeClickAction()
          }
        : undefined,
      style: {
        background: typeof config.background === 'string' ? config.background : undefined,
        borderColor: typeof config.borderColor === 'string' ? config.borderColor : undefined,
        borderStyle:
          typeof config.borderStyle === 'string'
            ? config.borderStyle
            : typeof config.borderColor === 'string'
              ? 'solid'
              : undefined,
        borderWidth: config.strokeHidden ? 0 : typeof config.borderWidth === 'number' ? config.borderWidth : undefined,
        borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
        opacity: typeof config.opacity === 'number' ? config.opacity : undefined,
        boxShadow: widgetShadow(config.shadowSize),
        overflow: config.overflow === 'visible' ? 'visible' : 'hidden',
        // A real mirror of the content (not a rotation); the same in designer, preview and runtime.
        transform:
          config.flipX === true || config.flipY === true
            ? `scale(${config.flipX === true ? -1 : 1}, ${config.flipY === true ? -1 : 1})`
            : undefined,
      },
    },
    createElement(WidgetLocaleContext.Provider, { value: locale }, content),
  )
}

/**
 * True when a re-render would show the same thing: every prop is unchanged
 * except possibly the tag snapshot, and the snapshot values of the tags this
 * widget reads are unchanged. With thousands of tags on screen, a poll then
 * only re-renders the widgets whose tag values actually changed.
 */
function sameRender(prev: WidgetRendererProps, next: WidgetRendererProps): boolean {
  for (const key of Object.keys(next) as Array<keyof WidgetRendererProps>) {
    if (key !== 'values' && !Object.is(prev[key], next[key])) return false
  }
  if (Object.keys(prev).length !== Object.keys(next).length) return false
  return sameBoundTagValues(next.widget, prev.values, next.values)
}

/** Renders one widget; skips re-rendering when the widget and its live values are unchanged. */
export const WidgetRenderer = memo(WidgetRendererComponent, sameRender)
