import { useTranslation } from 'react-i18next'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type {
  DesignerWidget,
  Model3DObject,
  Model3DObjectKind,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import {
  defaultConveyor,
  defaultObjectSize,
  MAX_OBJECTS,
  nextObjectId,
  objectSelectionKey,
  parseObjectBindingProperty,
  withObject,
} from '@/features/widgets/utils/model-3d-objects.utils'
import { parseLabelBindingProperty } from '@/features/widgets/utils/model-3d-labels.utils'
import { modelFormatOf, model3DSettings } from '@/features/widgets/utils/model-3d.utils'
import { uploadModelWithToast } from '../utils/designer-model.utils'

/** Unit new objects are sized from (converted CAD models are in metres). */
const NEW_OBJECT_UNIT = 1

/**
 * Scene objects of a MODEL_3D widget in the designer: add a primitive, a
 * conveyor or another uploaded model (placed in a row beside the model and
 * selected), change one, or remove it with its tag bindings.
 */
export function useModel3DObjects(
  widget: DesignerWidget,
  projectId: string | undefined,
  onConfigChange: (patch: WidgetConfig) => void,
  onBindingsChange: (bindings: WidgetBinding[]) => void,
) {
  const { t } = useTranslation()
  const objects = model3DSettings(widget.config).objects
  const full = objects.length >= MAX_OBJECTS

  const add = (kind: Model3DObjectKind, extra: Partial<Model3DObject> = {}) => {
    if (full) return
    const id = nextObjectId(objects)
    const size = extra.size ?? defaultObjectSize(kind, NEW_OBJECT_UNIT)
    const base = kind === 'conveyor' || kind === 'model' ? 0 : size[1] / 2
    const object: Partial<Model3DObject> = {
      kind,
      position: [objects.length * NEW_OBJECT_UNIT * 0.5, base, NEW_OBJECT_UNIT],
      rotation: [0, 0, 0],
      size,
      ...(kind === 'conveyor' ? { conveyor: defaultConveyor(NEW_OBJECT_UNIT) } : {}),
      ...extra,
    }
    onConfigChange({ objects: withObject(objects, id, object) })
    useModel3DEditorStore.getState().select(widget.id, objectSelectionKey(id))
  }

  const addModel = async (file: File) => {
    if (!projectId) return
    const asset = await uploadModelWithToast(projectId, file, t)
    if (asset) add('model', { url: asset.url, format: modelFormatOf(asset.url), name: asset.name })
  }

  const update = (id: string, patch: Partial<Model3DObject>) =>
    onConfigChange({ objects: withObject(objects, id, patch) })

  /** Removes the object with its labels and the tag bindings of both. */
  const remove = (id: string) => {
    const labels = model3DSettings(widget.config).labels
    const dropped = new Set(labels.filter((label) => label.part === objectSelectionKey(id)).map((label) => label.id))
    onConfigChange({
      objects: withObject(objects, id, null),
      ...(dropped.size ? { labels: labels.filter((label) => !dropped.has(label.id)) } : {}),
    })
    const bindings = widget.bindings ?? []
    const kept = bindings.filter(
      (binding) =>
        parseObjectBindingProperty(binding.property)?.id !== id &&
        !dropped.has(parseLabelBindingProperty(binding.property)?.id ?? ''),
    )
    if (kept.length !== bindings.length) onBindingsChange(kept)
    useModel3DEditorStore.getState().select(widget.id, null)
  }

  return { objects, full, add, addModel, update, remove }
}
