import { useCallback, useState } from 'react'
import type { WidgetConfig } from '@/features/widgets/types'
import type { ActiveRotationGuideState } from '../components/SmartGuidesOverlay'
import type { DesignerActions } from '../stores/designer.store'

/** Hover, inline typing and rotation callbacks of the canvas widgets (stable, so CanvasWidget's memo holds). */
export function useCanvasWidgetCallbacks(actions: DesignerActions) {
  const [hoveredWidgetId, setHoveredWidgetId] = useState<string | null>(null)
  const [activeRotationGuide, setActiveRotationGuide] = useState<ActiveRotationGuideState | null>(null)

  const onWidgetHoverChange = useCallback((widgetId: string, hovered: boolean) => {
    setHoveredWidgetId((previous) => (hovered ? widgetId : previous === widgetId ? null : previous))
  }, [])
  // Typing on the canvas is one undo step per edit session, like the property panel.
  const onInlineTextChange = useCallback(
    (widgetId: string, text: string) =>
      actions.updateWidgetConfig(widgetId, { text }, { historyGroup: `inline:${widgetId}:text` }),
    [actions],
  )
  const onInlineConfigChange = useCallback(
    (widgetId: string, patch: WidgetConfig) =>
      actions.updateWidgetConfig(widgetId, patch, { historyGroup: `inline:${widgetId}:text` }),
    [actions],
  )
  const onRotateCommit = useCallback(
    (widgetId: string, rotation: number) => {
      setActiveRotationGuide(null)
      actions.updateWidget(widgetId, { rotation })
    },
    [actions],
  )
  const onRotateGuideChange = useCallback((guideState: ActiveRotationGuideState | null) => {
    setActiveRotationGuide(guideState)
  }, [])

  return {
    hoveredWidgetId,
    activeRotationGuide,
    onWidgetHoverChange,
    onInlineTextChange,
    onInlineConfigChange,
    onRotateCommit,
    onRotateGuideChange,
  }
}
