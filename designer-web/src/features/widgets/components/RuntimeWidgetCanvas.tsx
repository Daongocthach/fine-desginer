import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { memo, useCallback, useMemo, useState } from 'react'
import { EmbeddedScreenContext, useEmbeddedScreen, type EmbeddedScreenInfo } from '../hooks/useEmbeddedScreen'
import { NavigationSelectionContext } from '../hooks/useNavigationSelection'
import { LatestTagValuesContext, useLatestTagValuesHolder } from '../hooks/useLatestTagValues'
import { RepeaterHostContext, type RepeaterHostValue, type RepeaterItemRenderArgs } from '../hooks/useRepeaterHost'
import { repeaterOwnerIds, repeaterTemplates } from '../utils/repeater.utils'
import { hiddenDescendantIds } from '../utils/hidden-ancestors.utils'
import { resolveWidgetBindingValues } from '../utils/binding-values.utils'
import { isActiveState } from '../utils/widget-values.utils'
import type { ProjectLanguage } from '@/features/projects/types'
import { WidgetRenderer } from './WidgetRenderer'
import type { DesignerWidget, TagWriter } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { useScriptWidgetMap } from '@/features/project-code/script-host/script-host.context'
import { scriptGeometry, widgetPropsOf } from '@/features/project-code/script-host/script-widgets'

const NO_SELECTION: Record<string, string> = {}
const NO_WIDGETS: DesignerWidget[] = []

interface RuntimeWidgetCanvasProps {
  widgets: DesignerWidget[]
  /** Screen being shown; highlights the navigation button that targets it. */
  screenId?: string
  width: number
  height: number
  projectId?: string
  locale?: string
  projectLanguages?: ProjectLanguage[]
  values?: TagValueSnapshot
  onLocaleChange?: (locale: string) => void
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (widgetId: string, tagMap?: PopupTagMap) => void
  onClosePopup: () => void
  onWriteTag?: TagWriter
  /** Widgets and size of the screens a SCREEN_CONTAINER shows (runtime and preview). */
  getScreenWidgets?: (screenId: string) => DesignerWidget[] | undefined
  getScreenInfo?: (screenId: string) => EmbeddedScreenInfo | undefined
}

function RuntimeWidgetCanvasComponent({
  widgets,
  screenId,
  projectId,
  locale,
  projectLanguages,
  values,
  onLocaleChange,
  onNavigate,
  onOpenPopup,
  onClosePopup,
  onWriteTag,
  getScreenWidgets,
  getScreenInfo,
}: RuntimeWidgetCanvasProps) {
  // Screens on the embedding path: this canvas's screen is added for the widgets inside it.
  const parentEmbedded = useEmbeddedScreen()
  const embeddedPath = useMemo(
    () => (screenId ? [...parentEmbedded.path, screenId] : parentEmbedded.path),
    [parentEmbedded.path, screenId],
  )
  // A SCREEN_CONTAINER draws the shown screen, and a REPEATER each of its items, as a nested
  // canvas: same values, handlers and popups. Repeater items have no screen of their own.
  const renderNested = useCallback(
    ({
      screenId: shownId,
      widgets: shownWidgets,
      width: shownWidth,
      height: shownHeight,
      key,
    }: RepeaterItemRenderArgs & { screenId?: string }) => (
      <RuntimeWidgetCanvas
        key={key}
        widgets={shownWidgets}
        screenId={shownId}
        width={shownWidth}
        height={shownHeight}
        projectId={projectId}
        locale={locale}
        projectLanguages={projectLanguages}
        values={values}
        onLocaleChange={onLocaleChange}
        onNavigate={onNavigate}
        onOpenPopup={onOpenPopup}
        onClosePopup={onClosePopup}
        onWriteTag={onWriteTag}
        getScreenWidgets={getScreenWidgets}
        getScreenInfo={getScreenInfo}
      />
    ),
    [
      getScreenInfo,
      getScreenWidgets,
      locale,
      onClosePopup,
      onLocaleChange,
      onNavigate,
      onOpenPopup,
      onWriteTag,
      projectId,
      projectLanguages,
      values,
    ],
  )
  // Template children of repeaters are drawn by their repeater, once per item, not by this canvas.
  const repeaterOwners = useMemo(() => repeaterOwnerIds(widgets), [widgets])
  const templates = useMemo(() => repeaterTemplates(widgets), [widgets])
  const repeaterHost = useMemo<RepeaterHostValue>(
    () => ({ templateOf: (id) => templates.get(id) ?? NO_WIDGETS, renderItem: renderNested }),
    [renderNested, templates],
  )
  const embeddedValue = useMemo(
    () => ({ getScreenWidgets, getScreenInfo, renderScreen: renderNested, path: embeddedPath }),
    [embeddedPath, getScreenInfo, getScreenWidgets, renderNested],
  )
  // Picks are per screen: navigating starts from that screen's own active item.
  const [selection, setSelection] = useState<{ screenId?: string; selected: Record<string, string> }>({
    screenId,
    selected: {},
  })
  const selected = selection.screenId === screenId ? selection.selected : NO_SELECTION
  const select = useCallback(
    (groupId: string, widgetId: string) =>
      setSelection((current) => ({
        screenId,
        selected: { ...(current.screenId === screenId ? current.selected : {}), [groupId]: widgetId },
      })),
    [screenId],
  )
  const navigationSelection = useMemo(() => ({ screenId, selected, select }), [screenId, selected, select])
  // Scripts may move and resize widgets (`ctx.widget(...).set({ x, y, width, height })`).
  const scriptProps = useScriptWidgetMap()
  // A hidden container hides what it holds (same rule as WidgetRenderer for the widget itself).
  const hiddenInside = useMemo(() => {
    const byId = new Map(widgets.map((widget) => [widget.id, widget]))
    return hiddenDescendantIds(widgets, (id) => {
      const widget = byId.get(id)
      if (!widget) return false
      const scriptVisible = widgetPropsOf(scriptProps, widget)?.visible
      if (scriptVisible !== undefined) return !isActiveState(scriptVisible)
      if (widget.visible === false) return true
      const bound = resolveWidgetBindingValues(widget, values, {
        requireUsableQuality: widget.config.strictData === true,
      })
      return 'visible' in bound && !isActiveState(bound.visible)
    })
  }, [scriptProps, values, widgets])
  // Actions read the newest snapshot, also for widgets the memo kept from re-rendering.
  const latestValues = useLatestTagValuesHolder(values)

  return (
    <LatestTagValuesContext.Provider value={latestValues}>
      <EmbeddedScreenContext.Provider value={embeddedValue}>
        <RepeaterHostContext.Provider value={repeaterHost}>
          <NavigationSelectionContext.Provider value={navigationSelection}>
            {widgets.map((widget) => {
              if (repeaterOwners.has(widget.id) || hiddenInside.has(widget.id)) return null
              const box = scriptGeometry(widgetPropsOf(scriptProps, widget), widget)
              return (
                // The wrapper takes no clicks itself: a hidden widget renders nothing inside it,
                // and an empty full-size wrapper must not block the widgets below.
                <div
                  key={widget.id}
                  className="pointer-events-none [&>*]:pointer-events-auto"
                  style={{
                    position: 'absolute',
                    left: box.x,
                    top: box.y,
                    width: box.width,
                    height: box.height,
                    transform: `rotate(${widget.rotation}deg)`,
                    zIndex: widget.zIndex,
                    transition:
                      box === widget
                        ? undefined
                        : 'left 200ms ease, top 200ms ease, width 200ms ease, height 200ms ease',
                  }}
                >
                  <WidgetRenderer
                    projectId={projectId}
                    runtime
                    locale={locale}
                    projectLanguages={projectLanguages}
                    onLocaleChange={onLocaleChange}
                    widget={widget}
                    values={values}
                    onNavigate={onNavigate}
                    onOpenPopup={onOpenPopup}
                    onClosePopup={onClosePopup}
                    onWriteTag={onWriteTag}
                  />
                </div>
              )
            })}
          </NavigationSelectionContext.Provider>
        </RepeaterHostContext.Provider>
      </EmbeddedScreenContext.Provider>
    </LatestTagValuesContext.Provider>
  )
}

// Page renders that do not change the canvas props (preview clock ticks, fetch
// status flips) skip the whole widget list instead of diffing every wrapper.
export const RuntimeWidgetCanvas = memo(RuntimeWidgetCanvasComponent)
