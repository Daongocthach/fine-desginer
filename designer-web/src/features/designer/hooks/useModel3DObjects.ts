import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { generateEquipmentModel } from '@/features/widgets/services/model-asset.service'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type {
  DesignerWidget,
  Model3DObject,
  Model3DObjectKind,
  Model3DParamValue,
  Model3DVector,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import {
  defaultConveyor,
  defaultObjectSize,
  MAX_OBJECTS,
  nextObjectId,
  objectSelectionKey,
  objectIdOfBinding,
  selectedObjectId,
  withObject,
} from '@/features/widgets/utils/model-3d-objects.utils'
import { parseLabelBindingProperty } from '@/features/widgets/utils/model-3d-labels.utils'
import { modelFormatOf, model3DSettings } from '@/features/widgets/utils/model-3d.utils'
import { getErrorMessage } from '@/services/api'
import { uploadModelWithToast } from '../utils/designer-model.utils'
import { equipmentObject } from '../utils/model-3d-equipment.utils'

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
  // Generating a component takes a moment: it lands in the objects as they are by then.
  const latest = useRef(objects)
  useEffect(() => {
    latest.current = objects
  })

  /** Adds an object at `at` (floor x, z: a drop point), else in a row beside the model, and selects it. */
  const add = (kind: Model3DObjectKind, extra: Partial<Model3DObject> = {}, at?: Model3DVector) => {
    const current = latest.current
    if (current.length >= MAX_OBJECTS) return
    const id = nextObjectId(current)
    const size = extra.size ?? defaultObjectSize(kind, NEW_OBJECT_UNIT)
    const base = kind === 'conveyor' || kind === 'model' ? 0 : size[1] / 2
    const object: Partial<Model3DObject> = {
      kind,
      position: at ? [at[0], base, at[2]] : [current.length * NEW_OBJECT_UNIT * 0.5, base, NEW_OBJECT_UNIT],
      rotation: [0, 0, 0],
      size,
      ...(kind === 'conveyor' ? { conveyor: defaultConveyor(NEW_OBJECT_UNIT) } : {}),
      ...extra,
    }
    const next = withObject(current, id, object)
    latest.current = next
    onConfigChange({ objects: next })
    useModel3DEditorStore.getState().select(widget.id, objectSelectionKey(id))
  }

  const addModel = async (file: File, at?: Model3DVector) => {
    if (!projectId) return
    const asset = await uploadModelWithToast(projectId, file, t)
    if (asset) add('model', { url: asset.url, format: modelFormatOf(asset.url), name: asset.name }, at)
  }

  /** Generates a library component (server) and adds it; same kind and params reuse the stored model. */
  const addEquipment = async (kind: string, at?: Model3DVector, params: Record<string, Model3DParamValue> = {}) => {
    if (!projectId || latest.current.length >= MAX_OBJECTS) return
    const name = t(`designer.model3d.library.kinds.${kind}`, { defaultValue: kind })
    const toastId = toast.loading(t('designer.model3d.library.generating', { name }))
    try {
      const generated = await generateEquipmentModel(projectId, kind, params)
      add('model', { ...equipmentObject(generated), name }, at)
      toast.dismiss(toastId)
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.model3d.library.failed')), { id: toastId })
    }
  }

  /** New params of a library component: the model is generated again, place and tags stay. */
  const regenerate = async (id: string, params: Record<string, Model3DParamValue>) => {
    const object = latest.current.find((item) => item.id === id)
    if (!projectId || !object?.equipment) return
    try {
      const generated = await generateEquipmentModel(projectId, object.equipment.kind, params)
      const patch = equipmentObject(generated)
      delete patch.size
      const next = withObject(latest.current, id, { ...patch, signals: patch.signals, ports: patch.ports })
      latest.current = next
      onConfigChange({ objects: next })
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.model3d.library.failed')))
    }
  }

  const update = (id: string, patch: Partial<Model3DObject>) =>
    onConfigChange({ objects: withObject(objects, id, patch) })

  /** Several objects changed at once (a drag of the selection): one config change. */
  const updateMany = (changes: readonly { id: string; change: Partial<Model3DObject> }[]) =>
    onConfigChange({
      objects: changes.reduce<Model3DObject[]>((list, { id, change }) => withObject(list, id, change), objects),
    })

  /** Removes objects with their labels and the tag bindings of both. */
  const removeMany = (ids: readonly string[]) => {
    const gone = new Set(ids)
    const labels = model3DSettings(widget.config).labels
    const dropped = new Set(
      labels.filter((label) => gone.has(selectedObjectId(label.part) ?? '')).map((label) => label.id),
    )
    onConfigChange({
      objects: objects.filter((object) => !gone.has(object.id)),
      ...(dropped.size ? { labels: labels.filter((label) => !dropped.has(label.id)) } : {}),
    })
    const bindings = widget.bindings ?? []
    const kept = bindings.filter(
      (binding) =>
        !gone.has(objectIdOfBinding(binding.property) ?? '') &&
        !dropped.has(parseLabelBindingProperty(binding.property)?.id ?? ''),
    )
    if (kept.length !== bindings.length) onBindingsChange(kept)
    useModel3DEditorStore.getState().select(widget.id, null)
  }

  /** Replaces the object list (arrange commands); `select` becomes the selection when given. */
  const replace = (next: Model3DObject[], select?: readonly string[]) => {
    onConfigChange({ objects: next })
    if (select?.length) useModel3DEditorStore.getState().selectMany(widget.id, select.map(objectSelectionKey))
  }

  return { objects, full, add, addModel, addEquipment, regenerate, update, updateMany, remove: (id: string) => removeMany([id]), removeMany, replace }
}
