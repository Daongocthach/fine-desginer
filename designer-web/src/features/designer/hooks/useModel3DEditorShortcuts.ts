import { useEffect, useRef } from 'react'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import type { Model3DEditing } from './useModel3DEditing'
import type { Model3DPartCommands } from './useModel3DPartCommands'

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

function hasTextSelection() {
  const selection = window.getSelection?.()
  return Boolean(selection && !selection.isCollapsed && selection.toString().trim())
}

/**
 * Keys of the 3D editor, as on the designer canvas where they exist: V orbit,
 * H pan, F zoom to the selection (fit when none), I isolate, Ctrl+Shift+H
 * hide/show, Ctrl+C/V copy and paste part settings or scene objects, Ctrl+D
 * duplicates and Delete removes the selected scene objects. Escape stops a joint pick, leaves isolation, drops the selection,
 * then closes the editor. WASD walking stays with the focused 3D canvas.
 */
export function useModel3DEditorShortcuts(
  widgetId: string,
  editing: Model3DEditing,
  commands: Model3DPartCommands,
  onClose: () => void,
) {
  const latest = useRef({ editing, commands, onClose })
  useEffect(() => {
    latest.current = { editing, commands, onClose }
  })

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return
      const { editing: current, commands: run, onClose: close } = latest.current
      const store = useModel3DEditorStore.getState()
      const selection = store.selection?.widgetId === widgetId ? store.selection : null
      const key = selection?.key ?? null
      const keys = selection?.keys ?? []
      const isolated = store.isolated?.widgetId === widgetId ? store.isolated.key : null
      const modifier = event.ctrlKey || event.metaKey
      const letter = event.key.toLowerCase()
      const handled = () => {
        event.preventDefault()
        event.stopPropagation()
      }

      if (event.key === 'Escape') {
        if (selection?.picking) store.setPicking(widgetId, false)
        else if (isolated) store.setIsolated(widgetId, null)
        else if (key) store.select(widgetId, null)
        else close()
        return
      }
      if (modifier && event.shiftKey && letter === 'h') {
        handled()
        run.toggleHidden(keys)
        return
      }
      if (modifier && !event.shiftKey && !event.altKey && (letter === 'c' || letter === 'v') && !hasTextSelection()) {
        if (letter === 'c') {
          if (selectedObjectId(key) || (run.canCopyObjects(keys) && (!key || !run.canCopy(key)))) {
            handled()
            run.copyObjects(keys)
          } else if (key && run.canCopy(key)) {
            handled()
            run.copy(key)
          }
        } else if (keys.some((item) => !selectedObjectId(item)) && run.canPaste(keys)) {
          handled()
          run.paste(keys)
        } else if (run.canPasteObjects()) {
          handled()
          run.pasteObjects()
        }
        return
      }
      if (modifier && !event.shiftKey && !event.altKey && letter === 'd') {
        if (run.objectCount(keys)) {
          handled()
          run.duplicate(keys)
        }
        return
      }
      if (modifier || event.altKey) return
      if ((event.key === 'Delete' || event.key === 'Backspace') && run.objectCount(keys)) {
        handled()
        run.removeObjects(keys)
      } else if (letter === 'f') {
        handled()
        if (key) run.focus(key)
        else current.moveCamera((camera) => camera.fit())
      } else if (letter === 'i') {
        const target = isolated ?? (key && !selectedObjectId(key) ? key : null)
        if (target) {
          handled()
          run.toggleIsolate(target)
        }
      } else if (letter === 'v') {
        store.setNavigation('orbit')
      } else if (letter === 'h') {
        store.setNavigation('pan')
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [widgetId])
}
