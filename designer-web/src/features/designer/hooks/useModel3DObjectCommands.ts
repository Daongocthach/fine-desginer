import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { Model3DVector } from '@/features/widgets/types'
import {
  alignObjects,
  arrayObject,
  cloneObjects,
  distributeObjects,
  dropToFloor,
  duplicateObjects,
  duplicateOffset,
  pasteObjects,
  type AlignEdge,
  type ArrangeAxis,
} from '@/features/widgets/utils/model-3d-arrange.utils'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import type { Model3DEditing } from './useModel3DEditing'

/** Gap between an object and its duplicate (model units). */
const DUPLICATE_GAP = 0.25

/** Object ids among selection keys (parts are left out). */
export function objectIdsOf(keys: readonly string[]): string[] {
  return keys.map(selectedObjectId).filter((id): id is string => Boolean(id))
}

/**
 * Arranging and copying scene objects in the 3D editor: copy/paste across 3D
 * widgets, duplicate, a row of copies, align, distribute, stand on the floor
 * and delete, on the selected objects. Each edit is one config change (one
 * undo step); new copies become the selection and never copy tag bindings.
 */
export function useModel3DObjectCommands(editing: Model3DEditing) {
  const { t } = useTranslation()
  const { sceneObjects } = editing
  const objects = sceneObjects.objects
  return {
    objectCount: (keys: readonly string[]) => objectIdsOf(keys).length,
    canCopyObjects: (keys: readonly string[]) => objectIdsOf(keys).length > 0,
    copyObjects: (keys: readonly string[]) => {
      const copied = cloneObjects(objects, objectIdsOf(keys))
      if (!copied.length) return
      useModel3DEditorStore.getState().setObjectClipboard(copied)
      toast.success(t('designer.model3d.editor.actions.copiedObjects', { count: copied.length }))
    },
    canPasteObjects: () => Boolean(useModel3DEditorStore.getState().objectClipboard?.length),
    pasteObjects: () => {
      const copied = useModel3DEditorStore.getState().objectClipboard
      if (!copied?.length) return
      const offset = duplicateOffset(
        copied,
        copied.map((item) => item.id),
        DUPLICATE_GAP,
      )
      const result = pasteObjects(objects, copied, offset)
      if (!result.ids.length) return
      sceneObjects.replace(result.objects, result.ids)
      toast.success(t('designer.model3d.editor.actions.pastedObjects', { count: result.ids.length }))
    },
    duplicate: (keys: readonly string[]) => {
      const ids = objectIdsOf(keys)
      if (!ids.length) return
      const result = duplicateObjects(objects, ids, duplicateOffset(objects, ids, DUPLICATE_GAP))
      if (result.ids.length) sceneObjects.replace(result.objects, result.ids)
    },
    array: (id: string, count: number, spacing: [number, number]) => {
      const result = arrayObject(objects, id, count, spacing)
      if (result.ids.length) sceneObjects.replace(result.objects, [id, ...result.ids])
    },
    align: (keys: readonly string[], axis: ArrangeAxis, edge: AlignEdge) =>
      sceneObjects.replace(alignObjects(objects, objectIdsOf(keys), axis, edge)),
    distribute: (keys: readonly string[], axis: ArrangeAxis) =>
      sceneObjects.replace(distributeObjects(objects, objectIdsOf(keys), axis)),
    toFloor: (keys: readonly string[]) => sceneObjects.replace(dropToFloor(objects, objectIdsOf(keys))),
    removeObjects: (keys: readonly string[]) => {
      const ids = objectIdsOf(keys)
      if (ids.length) sceneObjects.removeMany(ids)
    },
    /** Spacing a new row starts with: the object's footprint plus a gap, along X. */
    arraySpacing: (id: string): Model3DVector => {
      const object = objects.find((item) => item.id === id)
      return duplicateOffset(object ? [object] : [], [id], DUPLICATE_GAP)
    },
  }
}

export type Model3DObjectCommands = ReturnType<typeof useModel3DObjectCommands>
