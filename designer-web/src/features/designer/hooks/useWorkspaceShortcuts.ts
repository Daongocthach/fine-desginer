import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useDesignerActions, useDesignerStoreApi } from '../stores/designer.store'
import { extractImageFiles, uploadAndCreateImageWidgets } from '../utils/designer-image.utils'
import type { DesignerCommands } from './useDesignerCommands'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

interface UseWorkspaceShortcutsOptions {
  commands: DesignerCommands
  onSave: () => void
  onToggleLeftSidebar: () => void
  onToggleRightSidebar: () => void
  onShowShortcuts: () => void
}

/** Editor keyboard shortcuts. Paste turns clipboard images into image widgets, otherwise pastes widgets. */
export function useWorkspaceShortcuts({
  commands,
  onSave,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onShowShortcuts,
}: UseWorkspaceShortcutsOptions) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const store = useDesignerStoreApi()

  const handlePaste = useCallback(
    (event?: ClipboardEvent) => {
      if (event?.clipboardData) {
        const imageFiles = extractImageFiles(event.clipboardData)
        if (imageFiles.length > 0) {
          event.preventDefault()
          const { screen: currentScreen, widgets, snapToGrid, gridSize } = store.getState()
          if (!currentScreen) return
          void uploadAndCreateImageWidgets({
            files: imageFiles,
            screenId: currentScreen.id,
            screenWidth: currentScreen.width,
            screenHeight: currentScreen.height,
            widgets,
            snapToGrid,
            gridSize,
            actions,
            t,
          })
          return
        }
      }
      event?.preventDefault()
      // Widgets copied in another browser arrive as text; otherwise the last copy is used.
      void commands.paste(event?.clipboardData?.getData('text/plain'))
    },
    [actions, commands, store, t],
  )

  useKeyboardShortcuts({
    onUndo: commands.undo,
    onRedo: commands.redo,
    onSave,
    onZoomIn: commands.zoomIn,
    onZoomOut: commands.zoomOut,
    onZoomReset: commands.zoomReset,
    onAdjustFontSize: commands.adjustFontSize,
    onDuplicate: commands.duplicate,
    onCopy: commands.copy,
    onPaste: handlePaste,
    onSelectAll: commands.selectAll,
    onClearSelection: commands.clearSelection,
    onNudge: commands.nudge,
    onToggleLeftSidebar,
    onToggleRightSidebar,
    onCut: commands.cut,
    onDelete: commands.deleteSelection,
    onGroup: commands.group,
    onUngroup: commands.ungroup,
    onArrange: commands.arrange,
    onAlign: commands.align,
    onToggleLock: commands.toggleLock,
    onToggleVisible: commands.toggleVisible,
    onShowShortcuts,
  })
}
