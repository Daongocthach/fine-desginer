import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { WidgetConfig } from '@/features/widgets/types'
import {
  copiedStyle,
  findPart,
  partDisplayName,
  pasteStyle,
  resetStyles,
} from '@/features/widgets/utils/model-3d-editor.utils'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import { withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import type { Model3DEditing } from './useModel3DEditing'

/**
 * Commands of the 3D editor on parts and scene objects, shared by the
 * right-click menu, the toolbar and the keyboard shortcuts. Every command
 * that changes the model goes through the widget config (undo, autosave).
 */
export function useModel3DPartCommands(
  widgetId: string,
  editing: Model3DEditing,
  onConfigChange: (patch: WidgetConfig) => void,
) {
  const { t } = useTranslation()
  const { settings, tree, handle, sceneObjects } = editing
  const nameOf = (key: string) => {
    const objectId = selectedObjectId(key)
    if (objectId) {
      const object = settings.objects.find((item) => item.id === objectId)
      return object?.name ?? objectId
    }
    const part = findPart(tree, key)
    return part ? partDisplayName(part, settings.partNames) : key
  }
  const partKeys = (keys: readonly string[]) => keys.filter((key) => !selectedObjectId(key))
  const isolatedKey = () => {
    const isolated = useModel3DEditorStore.getState().isolated
    return isolated?.widgetId === widgetId ? isolated.key : null
  }

  return {
    nameOf,
    focus: (key: string) => handle?.focus(key),
    isIsolated: (key: string) => isolatedKey() === key,
    /** Shows the part alone, or everything again when it already is. */
    toggleIsolate: (key: string) => {
      const store = useModel3DEditorStore.getState()
      store.setIsolated(widgetId, isolatedKey() === key ? null : key)
    },
    exitIsolate: () => useModel3DEditorStore.getState().setIsolated(widgetId, null),
    allHidden: (keys: readonly string[]) =>
      partKeys(keys).length > 0 && partKeys(keys).every((key) => settings.parts[key]?.visible === false),
    /** Hides the parts, or shows them all when every one is hidden. */
    toggleHidden: (keys: readonly string[]) => {
      const parts = partKeys(keys)
      if (!parts.length) return
      const show = parts.every((key) => settings.parts[key]?.visible === false)
      let next = settings.parts
      for (const key of parts) next = withPartStyle(next, key, { visible: show })
      onConfigChange({ parts: next })
    },
    canCopy: (key: string) => !selectedObjectId(key) && Boolean(copiedStyle(settings.parts[key])),
    copy: (key: string) => {
      const style = copiedStyle(settings.parts[key])
      if (!style) {
        toast.info(t('designer.model3d.editor.actions.nothingToCopy', { name: nameOf(key) }))
        return
      }
      useModel3DEditorStore.getState().setClipboard(style)
      toast.success(t('designer.model3d.editor.actions.copied', { name: nameOf(key) }))
    },
    canPaste: (keys: readonly string[]) =>
      partKeys(keys).length > 0 && Boolean(useModel3DEditorStore.getState().clipboard),
    paste: (keys: readonly string[]) => {
      const clipboard = useModel3DEditorStore.getState().clipboard
      const parts = partKeys(keys)
      if (!clipboard || !parts.length) return
      onConfigChange({ parts: pasteStyle(settings.parts, parts, clipboard) })
      toast.success(t('designer.model3d.editor.actions.pasted', { count: parts.length }))
    },
    canReset: (keys: readonly string[]) => partKeys(keys).some((key) => settings.parts[key]),
    reset: (keys: readonly string[]) => onConfigChange({ parts: resetStyles(settings.parts, partKeys(keys)) }),
    removeObject: (key: string) => {
      const objectId = selectedObjectId(key)
      if (objectId) sceneObjects.remove(objectId)
    },
  }
}

export type Model3DPartCommands = ReturnType<typeof useModel3DPartCommands>
