import { LinkedCodeWidget } from '@/features/project-code/components/LinkedCodeWidget'
import { WidgetLocaleContext } from '../hooks/useWidgetLocale'
import { useWidgetWrite } from '../hooks/useWidgetWrite'
import { useWidgetWriteGuard } from '../hooks/useWidgetWriteGuard'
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
import { TriangleAlert } from 'lucide-react'
import { STALE_AFTER_MS } from '../constants/live-data.constants'
import { useLiveDataStale } from '../hooks/useLiveDataStale'
import {
  primaryBindingValue,
  resolveWidgetBindingValues,
  sameBoundTagValues,
  widgetDataQuality,
} from '../utils/binding-values.utils'
import { findWriteBinding, isBindingWritable, isWritableControl, toTagWriteValue } from '../utils/binding-write.utils'
import { isActiveState, widgetShadow } from '../utils/widget-values.utils'
import { withoutInvalidScadaBindings } from '../utils/scada-symbol-render.utils'
import { getWidgetComponent } from './widget-registry'
import type { DesignerWidget, TagWriter, WidgetComponentProps, WidgetConfig } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { cn } from '@/utils/cn'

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
  /** Runtime only: writes a value to a tag (WRITE_TAG click actions and writable controls). */
  onWriteTag?: TagWriter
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
  // Hooks stay above every early return below.
  const isGlobalStale = useLiveDataStale()
  const requestWrite = useWidgetWriteGuard()
  const writeBinding = findWriteBinding(widget)
  const writeTagId = writeBinding?.tagId
  const write = useWidgetWrite(writeTagId ? values?.[writeTagId] : undefined)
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
  const boundValues = resolveWidgetBindingValues(widget, values, {
    requireUsableQuality: widget.config.strictData === true,
  })
  // A bound `visible` hides the widget at runtime; the designer keeps it, faded, so it is not lost.
  const boundHidden = 'visible' in boundValues && !isActiveState(boundValues.visible)
  if (boundHidden && runtime) return null
  // Bound values override the static config, so every config key a renderer reads can be bound.
  // An unusable bound SCADA color (bad tag value, no rule matched) leaves the static color in place.
  const mergeableValues =
    widget.config.iconSet === 'scada' && widget.type.toUpperCase() === 'ICON'
      ? withoutInvalidScadaBindings(boundValues)
      : boundValues
  const effectiveConfig: WidgetConfig = { ...widget.config, ...mergeableValues }
  if ('disabled' in boundValues) effectiveConfig.disabled = isActiveState(boundValues.disabled)
  const effectiveWidget: DesignerWidget = { ...widget, config: effectiveConfig }
  // Resolved once; the primary value is picked from the same result.
  const resolvedValue = value ?? primaryBindingValue(boundValues)
  const widgetName = widget.name || widget.type
  // A momentary press cannot wait for a dialog: it is never confirmed.
  const widgetConfirms = effectiveConfig.behavior !== 'momentary' && effectiveConfig.confirm === true
  // The control writes its bound tag itself (WRITE/TWO_WAY binding on `value`).
  const controlWrites = Boolean(writeBinding && isWritableControl(effectiveWidget) && isBindingWritable(writeBinding))
  const onValueChange =
    runtime && onWriteTag && writeBinding && writeTagId && controlWrites && effectiveConfig.disabled !== true
      ? async (uiValue: unknown): Promise<boolean> => {
          const tagValue = toTagWriteValue(writeBinding, uiValue, values?.[writeTagId]?.value)
          if (tagValue === undefined) return false
          const granted = await requestWrite({
            name: widgetName,
            value: uiValue,
            confirm: widgetConfirms,
            message: typeof effectiveConfig.confirmMessage === 'string' ? effectiveConfig.confirmMessage : undefined,
          })
          if (!granted) return false
          return write.run(uiValue, () =>
            new Promise<boolean | void>((resolve) => resolve(onWriteTag(writeTagId, tagValue))).then(
              (ok) => ok !== false,
              () => false,
            ),
          )
        }
      : undefined
  const clickAction = findClickScreenAction(widget.actions)
  const actionName = getWidgetActionName(clickAction)
  const actionTarget = clickAction?.target?.trim()
  // A control writing its tag replaces a click action writing the same tag (no double write).
  const duplicateWrite = actionName === WIDGET_ACTION_WRITE_TAG && controlWrites && actionTarget === writeTagId
  const actionEnabled = Boolean(
    runtime &&
    !duplicateWrite &&
    effectiveConfig.disabled !== true &&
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
      const actionConfig = clickAction?.config as WriteTagActionConfig | undefined
      const next = writeTagActionValue(actionConfig, values?.[actionTarget]?.value)
      if (next === undefined) return
      // The action or the widget (a button's "require confirmation") can ask first; otherwise the write is immediate.
      if (actionConfig?.confirm !== true && !widgetConfirms) {
        void onWriteTag?.(actionTarget, next)
        return
      }
      const message =
        actionConfig?.confirmMessage ||
        (typeof effectiveConfig.confirmMessage === 'string' ? effectiveConfig.confirmMessage : undefined)
      void requestWrite({ name: widgetName, value: next, confirm: true, message }).then((granted) => {
        if (granted) void onWriteTag?.(actionTarget, next)
      })
    }
  }
  const shownValue = write.pending ? write.pendingValue : resolvedValue
  const renderContent = (text?: string) =>
    Component
      ? createElement(Component as ComponentType<WidgetComponentProps>, {
          widget:
            text === undefined ? effectiveWidget : { ...widget, config: { ...effectiveConfig, text, label: text } },
          value: text ?? shownValue,
          values: text === undefined ? boundValues : { ...boundValues, text },
          tagSnapshot: values,
          projectId,
          runtime,
          locale,
          projectLanguages,
          onLocaleChange,
          onNavigate: componentOnNavigate,
          onClosePopup,
          onValueChange,
          writePending: onValueChange ? write.writing : undefined,
        })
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
  const config = effectiveConfig
  const frame = createElement(
    'div',
    {
      className: actionEnabled
        ? 'hmi-theme h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
        : 'hmi-theme h-full w-full',
      role: actionEnabled ? 'button' : undefined,
      tabIndex: actionEnabled ? 0 : undefined,
      'aria-label': actionEnabled ? t('widgets.runAction', { name: widgetName }) : undefined,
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
  const baseElement = boundHidden
    ? createElement('div', { className: 'h-full w-full opacity-40', 'data-bound-hidden': 'true' }, frame)
    : frame

  if (!runtime) return baseElement

  const quality = widgetDataQuality(widget, values)
  // Priority: bad > noValue > stale > ok
  const effectiveQuality =
    quality === 'bad' ? 'bad' : quality === 'noValue' ? 'noValue' : isGlobalStale ? 'stale' : 'ok'

  if (effectiveQuality === 'ok') return baseElement

  const qualityTitle =
    effectiveQuality === 'bad'
      ? t('liveData.widgetBadQuality')
      : effectiveQuality === 'noValue'
        ? t('liveData.widgetNoValue')
        : t('liveData.widgetStale', { seconds: STALE_AFTER_MS / 1000 })

  const qualityClass = cn(
    'relative h-full w-full',
    effectiveQuality === 'bad' && 'outline-dashed outline-2 outline-amber-500 rounded-sm',
    effectiveQuality === 'noValue' && 'opacity-50',
    effectiveQuality === 'stale' && 'opacity-60',
  )

  return createElement(
    'div',
    {
      className: qualityClass,
      'data-quality': effectiveQuality,
      title: qualityTitle,
    },
    baseElement,
    effectiveQuality === 'bad' &&
      createElement(
        'div',
        { className: 'pointer-events-none absolute right-0.5 top-0.5 z-50 text-amber-500', 'aria-hidden': 'true' },
        createElement(TriangleAlert, { size: 12 }),
      ),
    createElement('span', { className: 'sr-only' }, qualityTitle),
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
