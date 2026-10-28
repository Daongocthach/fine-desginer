import { useMemo } from 'react'
import type { ProjectGlossaryTerm, ProjectLanguage } from '@/features/projects/types'
import { useProjectGlossary } from '@/features/projects/hooks'
import { applyGlossaryToWidgets } from '@/features/projects/utils'
import type { DesignerWidget } from '@/features/widgets/types'
import { findPopupOwnerId } from '../utils/canvas-gesture.utils'
import { calculateDistanceGuides, type DistanceGuide } from '../utils/smart-guides.utils'

const NO_GLOSSARY: ProjectGlossaryTerm[] = []
const NO_GUIDES: DistanceGuide[] = []

interface UseCanvasDisplayOptions {
  widgets: DesignerWidget[]
  selectedIds: string[]
  projectId: string | undefined
  locale?: string
  projectLanguages?: ProjectLanguage[]
}

/** Copies of the widgets as the canvas shows them (glossary text, popups) and which popup is in focus. */
export function useCanvasDisplay({
  widgets,
  selectedIds,
  projectId,
  locale,
  projectLanguages,
}: UseCanvasDisplayOptions) {
  // Derived once per widget list instead of walking ancestors for every widget on every render.
  const popupOwnerIds = useMemo(() => {
    const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]))
    return new Map(widgets.map((widget) => [widget.id, findPopupOwnerId(widget, widgetsById)]))
  }, [widgets])
  // `{t.key}` glossary tokens show their text in the language being edited. Only the
  // rendered copies change; the stored widgets keep the tokens, so saving does not bake them in.
  const glossary = useProjectGlossary(projectId).data ?? NO_GLOSSARY
  const defaultLocale =
    projectLanguages?.find((language) => language.isDefault)?.locale ?? projectLanguages?.[0]?.locale
  const displayWidgets = useMemo(
    () => (locale && defaultLocale ? applyGlossaryToWidgets(widgets, glossary, locale, defaultLocale) : widgets),
    [defaultLocale, glossary, locale, widgets],
  )
  const displayWidgetsById = useMemo(
    () => new Map(displayWidgets.map((widget) => [widget.id, widget])),
    [displayWidgets],
  )
  // Popups always render visible on the canvas; a stable copy keeps WidgetRenderer's memo effective.
  const shownPopups = useMemo(
    () =>
      new Map(
        displayWidgets
          .filter((widget) => widget.type.toUpperCase() === 'POPUP')
          .map((widget) => [widget.id, { ...widget, visible: true }]),
      ),
    [displayWidgets],
  )
  const focusedPopupId = useMemo(() => {
    for (const selectedId of selectedIds) {
      const popupId = popupOwnerIds.get(selectedId)
      if (popupId) return popupId
    }
    return null
  }, [popupOwnerIds, selectedIds])
  const focusedPopup = focusedPopupId ? widgets.find((widget) => widget.id === focusedPopupId) : undefined
  const focusedPopupOwner = focusedPopup?.parentWidgetId
    ? widgets.find((widget) => widget.id === focusedPopup.parentWidgetId)
    : undefined

  return { popupOwnerIds, displayWidgetsById, shownPopups, focusedPopupId, focusedPopup, focusedPopupOwner }
}

interface AltGuideOptions {
  enabled: boolean
  widgets: DesignerWidget[]
  selectedIds: string[]
  hoveredWidgetId: string | null
  screen: { width: number; height: number } | null | undefined
}

/** Holding Alt shows the distances from the selected widget to the hovered one (or to all others). */
export function useAltDistanceGuides({ enabled, widgets, selectedIds, hoveredWidgetId, screen }: AltGuideOptions) {
  return useMemo(() => {
    if (!enabled || selectedIds.length !== 1 || !screen) return NO_GUIDES
    const selectedWidget = widgets.find((widget) => widget.id === selectedIds[0])
    if (!selectedWidget) return NO_GUIDES
    const canvas = { canvasWidth: screen.width, canvasHeight: screen.height }

    if (hoveredWidgetId && hoveredWidgetId !== selectedWidget.id) {
      const target = widgets.find((widget) => widget.id === hoveredWidgetId)
      if (target) return calculateDistanceGuides({ subject: selectedWidget, targets: [target], ...canvas })
    }

    const others = widgets.filter((widget) => widget.id !== selectedWidget.id && widget.visible !== false)
    return calculateDistanceGuides({ subject: selectedWidget, targets: others, ...canvas })
  }, [enabled, hoveredWidgetId, screen, selectedIds, widgets])
}
