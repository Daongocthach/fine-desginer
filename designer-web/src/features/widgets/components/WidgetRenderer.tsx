import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { migrateRetiredEquipment } from '../utils/retired-equipment.utils'
import { resolveIconConfig } from '../utils/icon-presentation.utils'
import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { WebViewWidget } from './WebViewWidget'
import { htmlSourceOf } from '../utils/web-view.utils'
import { LinkedCodeWidget, type HtmlTagWriter } from '@/features/project-code/components/LinkedCodeWidget'
import { htmlTagRefsOf } from '@/features/project-code/utils/html-tag-refs.utils'
import { WidgetLocaleContext } from '../hooks/useWidgetLocale'
import { useWidgetWrite } from '../hooks/useWidgetWrite'
import { useWidgetWriteGuard } from '../hooks/useWidgetWriteGuard'
import { createElement, memo, useEffect, useMemo, type ComponentType, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectLanguage } from '@/features/projects/types'
import { useScriptHost, useScriptWidgetProps } from '@/features/project-code/script-host/script-host.context'
import { useScriptText } from '@/features/project-code/script-host/script-texts'
import { splitWidgetProps } from '@/features/project-code/script-host/script-widgets'
import { useWidgetEvents } from '../hooks/useWidgetEvents'
import { useRuntimeActions } from '../hooks/useRuntimeActions'
import { usePendingKeyCommit } from '../hooks/usePendingKeyCommit'
import { useWidgetPress } from '../hooks/useWidgetPress'
import { actionTypeOf, eventOptionsOf, withMigratedScript } from '../utils/event-actions.utils'
import { TriangleAlert } from 'lucide-react'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { STALE_AFTER_MS } from '../constants/live-data.constants'
import { useLiveDataStale } from '../hooks/useLiveDataStale'
import { newestValues, useLatestTagValues } from '../hooks/useLatestTagValues'
import {
  primaryBindingValue,
  resolveWidgetBindingValues,
  sameBoundTagValues,
  widgetDataQuality,
} from '../utils/binding-values.utils'
import { findWriteBinding, isBindingWritable, isWritableControl, toTagWriteValue } from '../utils/binding-write.utils'
import { isActiveState } from '../utils/widget-values.utils'
import { widgetFrameStyle } from '../utils/frame-style.utils'
import { withoutInvalidScadaBindings } from '../utils/scada-symbol-render.utils'
import { widgetBlinkPeriod, widgetMotionTransform, widgetSpinPeriod } from '../utils/widget-motion.utils'
import { hmiThemeVars } from '../utils/hmi-theme.utils'
import { getWidgetComponent } from './widget-registry'
import type { DesignerWidget, TagWriter, TagWriteValue, WidgetComponentProps, WidgetConfig } from '../types'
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
  onOpenPopup?: (screenId: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  /** Runtime only: writes a value to a tag (WRITE_TAG click actions and writable controls). */
  onWriteTag?: TagWriter
}

function WidgetRendererComponent({
  widget: sourceWidget,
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
  // Legacy script keys (old releases) run as RUN_SCRIPT actions; same object when there are none.
  const widget = useMemo(() => withMigratedScript(migrateRetiredEquipment(sourceWidget)), [sourceWidget])
  // Hooks stay above every early return below.
  const sampleAllowed = useWidgetSampleMode(runtime)
  const isGlobalStale = useLiveDataStale()
  const requestWrite = useWidgetWriteGuard()
  const runtimeActions = useRuntimeActions()
  const scriptHost = useScriptHost()
  const latestValues = useLatestTagValues()
  // Props a script set (`ctx.widget(...).set`, `ctx.setText`): they win over config and bound values.
  const {
    text: scriptSourceText,
    visible: scriptVisible,
    config: scriptConfig,
  } = splitWidgetProps(useScriptWidgetProps(widget))
  // A text a script set may use Language table tokens (`{t.status_stopped}`), shown in the runtime language.
  const scriptText = useScriptText(scriptSourceText)
  // Sessions the widget's scripts opened (LOAD listeners, timers) end when it leaves the screen.
  const widgetId = widget.id
  useEffect(() => () => scriptHost?.endWidget(widgetId), [scriptHost, widgetId])
  const writeBinding = findWriteBinding(widget)
  const writeTagId = writeBinding?.tagId
  const write = useWidgetWrite(writeTagId ? values?.[writeTagId] : undefined)
  const boundValues = resolveWidgetBindingValues(widget, values, {
    requireUsableQuality: widget.config.strictData === true,
  })
  // Values of the tags an HTML widget's code names, keyed by the name the code uses.
  const htmlTagRefs = widget.config.htmlTagRefs
  const htmlTags = useMemo(() => {
    const refs = htmlTagRefsOf({ htmlTagRefs })
    return refs.length ? Object.fromEntries(refs.map((ref) => [ref.name, values?.[ref.tagId]?.value])) : undefined
  }, [htmlTagRefs, values])
  const boundDisabled =
    'disabled' in scriptConfig
      ? isActiveState(scriptConfig.disabled)
      : 'disabled' in boundValues
        ? isActiveState(boundValues.disabled)
        : widget.config.disabled === true
  const widgetName = widget.name || widget.type
  const widgetConfirms = widget.config.behavior !== 'momentary' && widget.config.confirm === true
  // The control writes its bound tag itself (WRITE/TWO_WAY binding on `value`).
  const controlWrites = Boolean(writeBinding && isWritableControl(widget) && isBindingWritable(writeBinding))
  const events = useWidgetEvents({
    widget,
    runtime,
    disabled: boundDisabled,
    widgetName,
    boundValues,
    values,
    // A control writing its tag replaces a click action writing the same tag (no double write).
    skipWriteTagId: controlWrites ? writeTagId : undefined,
    widgetConfirms,
    widgetConfirmMessage: typeof widget.config.confirmMessage === 'string' ? widget.config.confirmMessage : undefined,
    requestWrite,
    onNavigate,
    onOpenPopup,
    onClosePopup,
    onWriteTag,
  })
  const { PRESS, RELEASE, WHILE_PRESSED, KEY } = events.chains
  const keyEnabled = Boolean(runtime && KEY.length)
  const pendingKey = usePendingKeyCommit()
  const press = useWidgetPress({
    enabled: Boolean(runtime && !boundDisabled && (PRESS.length || RELEASE.length || WHILE_PRESSED.length)),
    repeat: WHILE_PRESSED.length > 0,
    intervalMs: eventOptionsOf(WHILE_PRESSED).intervalMs,
    run: events.runPressEvent,
  })
  if (widget.visible === false && scriptVisible !== true) return null
  const Component = getWidgetComponent(widget.type)
  const linked = widget.type.toUpperCase() === 'HTML' || widget.config.htmlSource || widget.config.htmlAssetId
  if (!Component && !linked) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-hmi-warn/60 bg-hmi-warn/10 p-2 text-center text-xs text-hmi-warn">
        {t('widgets.unsupported', { type: widget.type })}
      </div>
    )
  }
  // A bound `visible` hides the widget at runtime; the designer keeps it, faded, so it is not lost.
  const boundHidden =
    scriptVisible !== undefined
      ? !isActiveState(scriptVisible)
      : 'visible' in boundValues && !isActiveState(boundValues.visible)
  if (boundHidden && runtime) return null
  // Bound values override the static config, so every config key a renderer reads can be bound.
  // An unusable bound SCADA color (bad tag value, no rule matched) leaves the static color in place.
  const mergeableValues =
    widget.config.iconSet === 'scada' && widget.type.toUpperCase() === 'ICON'
      ? withoutInvalidScadaBindings(boundValues)
      : boundValues
  let effectiveConfig: WidgetConfig = { ...widget.config, ...mergeableValues }
  if ('disabled' in boundValues) effectiveConfig.disabled = isActiveState(boundValues.disabled)
  if (widget.type.toUpperCase() === 'ICON')
    effectiveConfig = resolveIconConfig(effectiveConfig, mergeableValues, widget, values, sampleAllowed)
  effectiveConfig = { ...effectiveConfig, ...scriptConfig }
  if ('disabled' in scriptConfig) effectiveConfig.disabled = isActiveState(scriptConfig.disabled)
  const effectiveWidget: DesignerWidget = { ...widget, config: effectiveConfig }
  // Resolved once; the primary value is picked from the same result.
  const resolvedValue = value ?? primaryBindingValue(boundValues)
  const onValueChange =
    runtime && onWriteTag && writeBinding && writeTagId && controlWrites && effectiveConfig.disabled !== true
      ? async (uiValue: unknown): Promise<boolean> => {
          // The newest reading: a WRITE-only binding does not re-render the widget when its tag changes.
          const current = newestValues(latestValues, values)?.[writeTagId]?.value
          const tagValue = toTagWriteValue(writeBinding, uiValue, current)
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
  // Every commit goes through here, so a KEY press can wait for the write it caused.
  const trackedValueChange = onValueChange ? pendingKey.track(onValueChange) : undefined
  // CLICK chain: runnable actions only (a write of the tag the control writes itself is skipped).
  const clickRunnable = events.chains.CLICK.some((action) => {
    const type = actionTypeOf(action)
    const target = action.target?.trim()
    if (type === 'NAVIGATE_SCREEN') return Boolean(target && onNavigate)
    if (type === 'OPEN_POPUP') return Boolean(target && onOpenPopup)
    if (type === 'CLOSE_POPUP') return Boolean(onClosePopup)
    if (type === 'WRITE_TAG') return Boolean(target && onWriteTag && !(controlWrites && target === writeTagId))
    if (type === 'RUN_SCRIPT') return Boolean(scriptHost)
    if (type === 'FOCUS_3D') return Boolean(target && runtimeActions?.onFocus3D)
    return false
  })
  const actionEnabled = Boolean(runtime && clickRunnable && effectiveConfig.disabled !== true)
  const legacyNavigationWidget = widget.type.toUpperCase() === 'NAVIGATION_BUTTON'
  const componentOnNavigate = actionEnabled && legacyNavigationWidget ? () => undefined : onNavigate
  const executeClickAction = () => events.dispatch('CLICK')
  const partClickEnabled = Boolean(runtime && events.chains.PART_CLICK.length && effectiveConfig.disabled !== true)
  const dispatchPartClick = (partKey: string) => events.dispatch('PART_CLICK', { targetId: partKey })
  const shownValue = write.pending ? write.pendingValue : resolvedValue
  // `fine.writeTag` of an HTML widget: only tags its code names for writing, with the widget's confirmation.
  const htmlWriteTag: HtmlTagWriter | undefined =
    runtime && onWriteTag && linked && effectiveConfig.disabled !== true
      ? async (name, value) => {
          const ref = htmlTagRefsOf(widget.config).find((item) => item.name === name && item.write)
          if (!ref || !['number', 'boolean', 'string'].includes(typeof value)) return false
          if (typeof value === 'number' && !Number.isFinite(value)) return false
          const granted = await requestWrite({
            name: widgetName,
            value,
            confirm: widgetConfirms,
            message: typeof effectiveConfig.confirmMessage === 'string' ? effectiveConfig.confirmMessage : undefined,
          })
          if (!granted) return false
          try {
            return (await onWriteTag(ref.tagId, value as TagWriteValue)) !== false
          } catch {
            return false
          }
        }
      : undefined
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
          onValueChange: trackedValueChange,
          writePending: onValueChange ? write.writing : undefined,
          onPartClick: partClickEnabled ? dispatchPartClick : undefined,
        })
      : null
  const webView = widget.type.toUpperCase() === 'HTML' && htmlSourceOf(widget.config) === 'url'
  const content = webView ? (
    <WebViewWidget
      url={effectiveConfig.url}
      allowScripts={effectiveConfig.allowScripts}
      keepUrls={effectiveConfig.keepUrls}
      forwardLocale={effectiveConfig.forwardLocale}
      fullscreenButton={effectiveConfig.fullscreenButton}
      locale={locale}
      runtime={runtime}
      title={widget.name}
    />
  ) : linked ? (
    <LinkedCodeWidget
      widget={widget}
      projectId={projectId}
      runtime={runtime}
      values={boundValues}
      tags={htmlTags}
      onWriteTag={htmlWriteTag}
      text={scriptText}
      locale={locale}
      onEvent={(event) =>
        event.type === 'CLICK'
          ? events.dispatch('CLICK', { targetId: event.targetId })
          : events.dispatch('INPUT_CHANGE', { value: event.value, checked: event.checked, targetId: event.targetId })
      }
    />
  ) : (
    renderContent(scriptText)
  )
  const config = effectiveConfig
  const flip =
    config.flipX === true || config.flipY === true
      ? `scale(${config.flipX === true ? -1 : 1}, ${config.flipY === true ? -1 : 1})`
      : undefined
  // Dynamic properties (bound to tags): movement, rotation, size and blinking. Runtime only, so the
  // designer's selection box always matches the design geometry.
  const motion = runtime ? widgetMotionTransform(config) : undefined
  const blinkPeriod = runtime ? widgetBlinkPeriod(config) : undefined
  const spinPeriod = runtime ? widgetSpinPeriod(config) : undefined
  const frameClass = cn(
    'hmi-theme h-full w-full',
    (actionEnabled || press) &&
      'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmi-accent',
    blinkPeriod !== undefined && 'hmi-blink',
  )
  // Frame keydown: KEY chains (any key pressed inside the frame, child inputs included), then the
  // Enter/Space click of a focused frame. The input's own commit ran first (child handlers run before this).
  const handleFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (keyEnabled) events.dispatchKey(event.key, pendingKey.take())
    if (!actionEnabled || event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    executeClickAction()
  }
  const frame = createElement(
    'div',
    {
      className: frameClass,
      'data-blink': blinkPeriod !== undefined ? 'true' : undefined,
      role: actionEnabled ? 'button' : undefined,
      tabIndex: actionEnabled ? 0 : undefined,
      'aria-label': actionEnabled ? t('widgets.runAction', { name: widgetName }) : undefined,
      onClickCapture: actionEnabled ? executeClickAction : undefined,
      // PRESS / RELEASE / WHILE_PRESSED; CLICK still fires (no preventDefault).
      onPointerDown: press?.onPointerDown,
      // Capture: forget a commit left over from an earlier event, before the child's commit of this key.
      onKeyDownCapture: keyEnabled ? pendingKey.clear : undefined,
      onKeyDown: keyEnabled || actionEnabled ? handleFrameKeyDown : undefined,
      style: {
        // Fill layers, border, radius, opacity, effects, filters, clip, text glow (frame-style.utils).
        ...widgetFrameStyle(config),
        overflow: config.overflow === 'visible' ? 'visible' : 'hidden',
        // A real mirror of the content (not a rotation); the same in designer, preview and runtime.
        transform: [motion, flip].filter(Boolean).join(' ') || undefined,
        transition: motion ? 'transform 0.3s ease' : undefined,
        // A held touch must not turn into a scroll (which would cancel the press early).
        touchAction: press ? 'none' : undefined,
        ['--hmi-blink-period' as string]: blinkPeriod !== undefined ? `${blinkPeriod}ms` : undefined,
        ...hmiThemeVars(config.hmiTheme),
      },
    },
    createElement(WidgetLocaleContext.Provider, { value: locale }, content),
  )
  // Continuous spin (fans, motors): an outer layer turns, so it adds to the frame's own transform.
  const spun =
    spinPeriod === undefined
      ? frame
      : createElement(
          'div',
          {
            className: 'hmi-spin h-full w-full',
            'data-spin': 'true',
            style: {
              ['--hmi-spin-period' as string]: `${Math.abs(spinPeriod)}ms`,
              animationDirection: spinPeriod < 0 ? 'reverse' : undefined,
            },
          },
          frame,
        )
  const baseElement = boundHidden
    ? createElement('div', { className: 'h-full w-full opacity-40', 'data-bound-hidden': 'true' }, spun)
    : spun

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
    effectiveQuality === 'bad' && 'outline-dashed outline-2 outline-hmi-warn rounded-sm',
    effectiveQuality === 'noValue' && 'opacity-50',
    effectiveQuality === 'stale' && 'opacity-60',
  )

  return createElement(
    'div',
    {
      className: qualityClass,
      'data-quality': effectiveQuality,
    },
    baseElement,
    effectiveQuality === 'bad' &&
      createElement(SimpleTooltip, {
        content: qualityTitle,
        children: createElement(
          'div',
          { className: 'absolute right-0.5 top-0.5 z-50 text-hmi-warn', 'aria-hidden': 'true' },
          createElement(TriangleAlert, { size: 12 }),
        ),
      }),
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
