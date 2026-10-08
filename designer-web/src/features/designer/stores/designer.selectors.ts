import type { DesignerWidget } from '@/features/widgets/types'
import type { DesignerStore } from './designer.store'

/** Selectors that return stored values or primitives, so they are safe without `useShallow`. */
export const selectScreen = (state: DesignerStore) => state.screen
export const selectWidgets = (state: DesignerStore) => state.widgets
export const selectSelectedIds = (state: DesignerStore) => state.selectedIds
export const selectSelectedCell = (state: DesignerStore) => state.selectedCell
export const selectZoom = (state: DesignerStore) => state.zoom
export const selectGridSize = (state: DesignerStore) => state.gridSize
export const selectSnapToGrid = (state: DesignerStore) => state.snapToGrid
export const selectSaveState = (state: DesignerStore) => state.saveState
export const selectSaveConflict = (state: DesignerStore) => state.saveConflict
export const selectDocumentRevision = (state: DesignerStore) => state.documentRevision
export const selectCanUndo = (state: DesignerStore) => state.past.length > 0
export const selectCanRedo = (state: DesignerStore) => state.future.length > 0
export const selectWidgetCount = (state: DesignerStore) => state.widgets.length
export const selectPrimarySelectedId = (state: DesignerStore): string | null => state.selectedIds[0] ?? null

/** Edits not yet confirmed by the server (including a save in progress). */
export const selectHasUnsavedChanges = (state: DesignerStore) =>
  state.saveState === 'dirty' || state.saveState === 'error' || state.saveState === 'saving'

/** The primary selected widget (the first one selected), or null. */
export const selectSelectedWidget = (state: DesignerStore): DesignerWidget | null => {
  const id = state.selectedIds[0]
  return id ? (state.widgets.find((widget) => widget.id === id) ?? null) : null
}
