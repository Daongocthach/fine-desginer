import { useMemo } from 'react'
import type { ProjectGlossaryTerm, ProjectLanguage } from '@/features/projects/types'
import { useProjectGlossary } from '@/features/projects/hooks'
import { applyGlossaryToWidgets } from '@/features/projects/utils'
import type { DesignerWidget } from '@/features/widgets/types'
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
  projectId,
  locale,
  projectLanguages,
}: UseCanvasDisplayOptions) {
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
  return { displayWidgetsById }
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
