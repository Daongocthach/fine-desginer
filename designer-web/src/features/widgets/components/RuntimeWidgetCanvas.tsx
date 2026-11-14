import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { memo, useCallback, useMemo, useState } from 'react'
import { EmbeddedScreenContext, useEmbeddedScreen, type EmbeddedScreenInfo } from '../hooks/useEmbeddedScreen'
import { NavigationSelectionContext } from '../hooks/useNavigationSelection'
import { RepeaterHostContext, type RepeaterHostValue, type RepeaterItemRenderArgs } from '../hooks/useRepeaterHost'
import { repeaterOwnerIds, repeaterTemplates } from '../utils/repeater.utils'
import type { ProjectLanguage } from '@/features/projects/types'
import { WidgetRenderer } from './WidgetRenderer'
import type { DesignerWidget, TagWriter } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'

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
  popupStack: string[]
  onLocaleChange?: (locale: string) => void
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (widgetId: string, tagMap?: PopupTagMap) => void
  onClosePopup: () => void
  onWriteTag?: TagWriter
  /** Widgets and size of the screens a SCREEN_CONTAINER shows (runtime and preview). */
  getScreenWidgets?: (screenId: string) => DesignerWidget[] | undefined
  getScreenInfo?: (screenId: string) => EmbeddedScreenInfo | undefined
}

function popupOwnerId(widget: DesignerWidget, widgetsById: Map<string, DesignerWidget>): string | null {
  let current: DesignerWidget | undefined = widget
  const visited = new Set<string>()
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    if (current.type.toUpperCase() === 'POPUP') return current.id
    current = current.parentWidgetId ? widgetsById.get(current.parentWidgetId) : undefined
  }
  return null
}

function RuntimeWidgetCanvasComponent({
  widgets,
  screenId,
  width,
  height,
  projectId,
  locale,
  projectLanguages,
  values,
  popupStack,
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
        popupStack={popupStack}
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
      popupStack,
      projectId,
      projectLanguages,
      values,
    ],
  )
  // Template children of repeaters are drawn by their repeater, once per item, not by this canvas.
  const repeaterOwners = useMemo(() => repeaterOwnerIds(widgets), [widgets])
  const templates = useMemo(() => repeaterTemplates(widgets, repeaterOwners), [repeaterOwners, widgets])
  const repeaterHost = useMemo<RepeaterHostValue>(
    () => ({ templateOf: (id) => templates.get(id) ?? NO_WIDGETS, renderItem: renderNested }),
    [renderNested, templates],
  )
  const embeddedValue = useMemo(
    () => ({ getScreenWidgets, getScreenInfo, renderScreen: renderNested, path: embeddedPath }),
    [embeddedPath, getScreenInfo, getScreenWidgets, renderNested],
  )
  const widgetsById = useMemo(() => new Map(widgets.map((widget) => [widget.id, widget])), [widgets])
  // Owner popup per widget, computed once per widget list rather than per poll.
  const popupOwners = useMemo(
    () => new Map(widgets.map((widget) => [widget.id, popupOwnerId(widget, widgetsById)])),
    [widgets, widgetsById],
  )
  // Popup widgets are always rendered visible; keep that copy stable too.
  const shownPopups = useMemo(
    () =>
      new Map(
        widgets
          .filter((widget) => widget.type.toUpperCase() === 'POPUP')
          .map((widget) => [widget.id, { ...widget, visible: true }]),
      ),
    [widgets],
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
  const activePopupIds = new Set(popupStack)
  const activePopups = popupStack
    .map((id) => widgetsById.get(id))
    .filter((widget): widget is DesignerWidget => widget?.type.toUpperCase() === 'POPUP')

  return (
    <EmbeddedScreenContext.Provider value={embeddedValue}>
      <RepeaterHostContext.Provider value={repeaterHost}>
        <NavigationSelectionContext.Provider value={navigationSelection}>
          {activePopups.map((popup, index) => {
            const owner = popup.parentWidgetId ? widgetsById.get(popup.parentWidgetId) : undefined
            const closeOnBackdrop = popup.config.closeOnBackdrop !== false
            return (
              <div
                key={`backdrop-${popup.id}`}
                aria-hidden="true"
                onClick={index === activePopups.length - 1 && closeOnBackdrop ? onClosePopup : undefined}
                className="absolute"
                style={{
                  left: owner?.x ?? 0,
                  top: owner?.y ?? 0,
                  width: owner?.width ?? width,
                  height: owner?.height ?? height,
                  zIndex: 10000 + index * 10000,
                  background:
                    typeof popup.config.backdropColor === 'string'
                      ? popup.config.backdropColor
                      : 'rgba(15, 23, 42, 0.55)',
                }}
              />
            )
          })}

          {widgets.map((widget) => {
            if (repeaterOwners.has(widget.id)) return null
            const popupId = popupOwners.get(widget.id) ?? null
            if (popupId && !activePopupIds.has(popupId)) return null
            const popupIndex = popupId ? popupStack.indexOf(popupId) : -1
            const popupWidget = widget.type.toUpperCase() === 'POPUP'
            const renderedWidget = shownPopups.get(widget.id) ?? widget
            return (
              // The wrapper takes no clicks itself: a hidden widget renders nothing inside it,
              // and an empty full-size wrapper must not block the widgets below.
              <div
                key={widget.id}
                className="pointer-events-none [&>*]:pointer-events-auto"
                style={{
                  position: 'absolute',
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  transform: `rotate(${popupWidget ? 0 : widget.rotation}deg)`,
                  zIndex:
                    popupIndex >= 0
                      ? 10001 + popupIndex * 10000 + (popupWidget ? 0 : widget.zIndex + 1)
                      : widget.zIndex,
                }}
              >
                <WidgetRenderer
                  projectId={projectId}
                  runtime
                  locale={locale}
                  projectLanguages={projectLanguages}
                  onLocaleChange={onLocaleChange}
                  widget={renderedWidget}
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
  )
}

// Page renders that do not change the canvas props (preview clock ticks, fetch
// status flips) skip the whole widget list instead of diffing every wrapper.
export const RuntimeWidgetCanvas = memo(RuntimeWidgetCanvasComponent)
