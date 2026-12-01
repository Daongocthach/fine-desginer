import { useEffect, useMemo } from 'react'
import type { Model3DViewportHandle } from '@/features/widgets/components/model-3d/Model3DViewport'
import { selectionOf, useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type {
  DesignerWidget,
  Model3DPart,
  Model3DSettings,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import { boundPartKeys, model3DSettings, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { useModel3DObjects } from './useModel3DObjects'

const NO_PARTS: Model3DPart[] = []

function findPart(parts: readonly Model3DPart[], key: string): Model3DPart | undefined {
  for (const part of parts) {
    if (part.key === key) return part
    const found = findPart(part.children, key)
    if (found) return found
  }
  return undefined
}

/**
 * State of the 3D editor of one MODEL_3D widget: its part tree, the selected
 * part or scene object, and the changes made on the viewport (joint origin
 * picked, object moved with the gizmo) written to the widget config.
 */
export function useModel3DEditing(
  widget: DesignerWidget,
  projectId: string | undefined,
  onConfigChange: (patch: WidgetConfig) => void,
  onBindingsChange: (bindings: WidgetBinding[]) => void,
) {
  const settings = model3DSettings(widget.config)
  const widgetId = widget.id
  const tree = useModel3DEditorStore((state) => state.trees[widgetId] ?? NO_PARTS)
  const handle = useModel3DEditorStore((state) => state.handles[widgetId])
  const selection = useModel3DEditorStore((state) => selectionOf(state, widgetId))
  const pendingPivot = useModel3DEditorStore((state) => state.pendingPivot)
  const pendingObjectChange = useModel3DEditorStore((state) => state.pendingObjectChange)
  const boundKeys = useMemo(() => boundPartKeys(widget.bindings), [widget.bindings])
  const highlight = selection?.key ?? null
  const selectedPart = highlight ? findPart(tree, highlight) : undefined
  const sceneObjects = useModel3DObjects(widget, projectId, onConfigChange, onBindingsChange)
  const selectedObject = settings.objects.find((object) => object.id === selectedObjectId(highlight))

  // An object moved with the gizmo lands in this widget's config.
  useEffect(() => {
    if (!pendingObjectChange || pendingObjectChange.widgetId !== widgetId) return
    useModel3DEditorStore.getState().clearPendingObjectChange()
    sceneObjects.update(pendingObjectChange.id, pendingObjectChange.change)
  }, [pendingObjectChange, sceneObjects, widgetId])

  // A joint origin picked on the model lands in this widget's config.
  const partsKey = JSON.stringify(settings.parts)
  useEffect(() => {
    if (!pendingPivot || pendingPivot.widgetId !== widgetId) return
    useModel3DEditorStore.getState().clearPendingPivot()
    const parts = JSON.parse(partsKey) as Model3DSettings['parts']
    const patch = pendingPivot.axis
      ? { pivot: pendingPivot.point, axis: pendingPivot.axis }
      : { pivot: pendingPivot.point }
    onConfigChange({ parts: withPartStyle(parts, pendingPivot.key, patch) })
  }, [onConfigChange, partsKey, pendingPivot, widgetId])

  // Preset views and fit are saved at once, like an orbit.
  const moveCamera = (move: (viewport: Model3DViewportHandle) => void) => {
    if (!handle) return
    move(handle)
    onConfigChange({ camera: handle.getCamera() })
  }

  return {
    settings,
    tree,
    handle,
    selection,
    highlight,
    boundKeys,
    selectedPart,
    selectedObject,
    sceneObjects,
    moveCamera,
  }
}

export type Model3DEditing = ReturnType<typeof useModel3DEditing>
