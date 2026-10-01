import { memo, useMemo } from 'react'
import type { ProjectLanguage } from '@/features/projects/types'
import { WidgetRenderer } from './WidgetRenderer'
import type { DesignerWidget } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'

interface RuntimeWidgetCanvasProps {
  widgets: DesignerWidget[]
  width: number
  height: number
  projectId?: string
  locale?: string
  projectLanguages?: ProjectLanguage[]
  values?: TagValueSnapshot
  popupStack: string[]
  onLocaleChange?: (locale: string) => void
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (widgetId: string) => void
  onClosePopup: () => void
  onWriteTag?: (tagId: string, value: number | boolean | string) => void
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
}: RuntimeWidgetCanvasProps) {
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
  const activePopupIds = new Set(popupStack)
  const activePopups = popupStack
    .map((id) => widgetsById.get(id))
    .filter((widget): widget is DesignerWidget => widget?.type.toUpperCase() === 'POPUP')

  return (
    <>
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
                typeof popup.config.backdropColor === 'string' ? popup.config.backdropColor : 'rgba(15, 23, 42, 0.55)',
            }}
          />
        )
      })}

      {widgets.map((widget) => {
        const popupId = popupOwners.get(widget.id) ?? null
        if (popupId && !activePopupIds.has(popupId)) return null
        const popupIndex = popupId ? popupStack.indexOf(popupId) : -1
        const popupWidget = widget.type.toUpperCase() === 'POPUP'
        const renderedWidget = shownPopups.get(widget.id) ?? widget
        return (
          <div
            key={widget.id}
            style={{
              position: 'absolute',
              left: widget.x,
              top: widget.y,
              width: widget.width,
              height: widget.height,
              transform: `rotate(${popupWidget ? 0 : widget.rotation}deg)`,
              zIndex:
                popupIndex >= 0 ? 10001 + popupIndex * 10000 + (popupWidget ? 0 : widget.zIndex + 1) : widget.zIndex,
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
    </>
  )
}

// Page renders that do not change the canvas props (preview clock ticks, fetch
// status flips) skip the whole widget list instead of diffing every wrapper.
export const RuntimeWidgetCanvas = memo(RuntimeWidgetCanvasComponent)
