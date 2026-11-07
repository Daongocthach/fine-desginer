import { createContext, createElement, useContext, useState, type PropsWithChildren } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import i18n from '@/i18n/config'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerScreen, DesignerSnapshot } from '@/features/designer/types'
import type { DesignerWidget, WidgetConfig, WidgetCreateInput, WidgetPatch } from '@/features/widgets/types'
import type { DesignChanges } from '../types/collaboration.types'
import {
  createInitialDesignerState,
  designerReducer,
  type DesignerAction,
  type DesignerChangeSet,
  type DesignerEditOptions,
  type DesignerState,
} from './designer.reducer'

export type {
  DesignerChangeSet,
  DesignerEditOptions,
  DesignerSaveState,
  DesignerState,
  WidgetBatchPatch,
} from './designer.reducer'

export interface DesignerActions {
  load: (screen: DesignerScreen | null, widgets: DesignerWidget[]) => void
  replaceDocument: (screen: DesignerScreen | null, widgets: DesignerWidget[]) => void
  replaceSavedDocument: (screen: DesignerScreen | null, widgets: DesignerWidget[], serverVersion: number) => void
  setScreen: (screen: DesignerScreen | null, options?: DesignerEditOptions) => void
  replaceWidgets: (widgets: DesignerWidget[]) => void
  addWidget: (widget: WidgetCreateInput) => void
  addWidgets: (widgets: WidgetCreateInput[]) => void
  updateWidget: (id: string, patch: WidgetPatch, options?: DesignerEditOptions) => void
  updateWidgetConfig: (id: string, patch: WidgetConfig, options?: DesignerEditOptions) => void
  /** Ends the current edit session, so the next edit is a new undo step. */
  endHistoryGroup: () => void
  removeWidgets: (ids: string[]) => void
  /** Several changes as one undo step (see `DesignerChangeSet`). */
  applyChanges: (changes: DesignerChangeSet) => void
  select: (ids: string[], append?: boolean) => void
  clearSelection: () => void
  /** Selects one cell of a table widget (the table becomes the single selected widget). */
  selectTableCell: (widgetId: string, key: string) => void
  /** Leaves the selected table cell; the table stays selected. */
  clearTableCell: () => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  setGrid: (gridSize?: number, snapToGrid?: boolean) => void
  setDocumentLocked: (locked: boolean) => void
  markSaving: (revision: number) => void
  markSaved: (revision: number, serverVersion: number) => void
  markSaveError: (revision: number, message: string, retryable?: boolean) => void
  /** The screen changed elsewhere: stop saving until the latest design is loaded. */
  markSaveConflict: (message: string) => void
  /** Applies another editor's changes without an undo step or a save. */
  applyRemoteChanges: (changes: DesignChanges) => void
  /** A newer stored version already shown by this editor (saved by a collaborator). */
  adoptServerVersion: (serverVersion: number) => void
  /** Makes the document save again (e.g. a collaborator left with unsaved changes). */
  markDirty: () => void
  undo: () => void
  redo: () => void
}

/** State of one open screen plus the actions that change it; `actions` never changes identity. */
export type DesignerStore = DesignerState & { actions: DesignerActions }

export type DesignerStoreApi = StoreApi<DesignerStore>

/**
 * Creates the store of one designer instance. Every open screen gets its own
 * store, so undo history, selection and save state never leak between screens.
 */
export function createDesignerStore(initial?: Partial<DesignerSnapshot>): DesignerStoreApi {
  return createStore<DesignerStore>()((set) => {
    // The reducer returns the same state when nothing changes; returning the
    // store itself then skips notifying subscribers.
    const dispatch = (action: DesignerAction) =>
      set((store) => {
        const next = designerReducer(store, action)
        return next === store ? store : next
      })

    return {
      ...createInitialDesignerState(initial),
      actions: {
        load: (screen, widgets) => dispatch({ type: 'load', screen, widgets }),
        replaceDocument: (screen, widgets) => dispatch({ type: 'replace-document', screen, widgets }),
        replaceSavedDocument: (screen, widgets, serverVersion) =>
          dispatch({ type: 'replace-saved-document', screen, widgets, serverVersion }),
        setScreen: (screen, options) => dispatch({ type: 'set-screen', screen, historyGroup: options?.historyGroup }),
        replaceWidgets: (widgets) => dispatch({ type: 'replace-widgets', widgets }),
        addWidget: (widget) => dispatch({ type: 'add-widget', widget }),
        addWidgets: (widgets) => dispatch({ type: 'add-widgets', widgets }),
        updateWidget: (id, patch, options) =>
          dispatch({ type: 'update-widget', id, patch, historyGroup: options?.historyGroup }),
        updateWidgetConfig: (id, patch, options) =>
          dispatch({ type: 'update-widget-config', id, patch, historyGroup: options?.historyGroup }),
        endHistoryGroup: () => dispatch({ type: 'end-history-group' }),
        removeWidgets: (ids) => dispatch({ type: 'remove-widgets', ids }),
        applyChanges: (changes) => dispatch({ type: 'apply-changes', changes }),
        select: (ids, append) => dispatch({ type: 'select', ids, append }),
        clearSelection: () => dispatch({ type: 'clear-selection' }),
        selectTableCell: (widgetId, key) => dispatch({ type: 'select-table-cell', widgetId, key }),
        clearTableCell: () => dispatch({ type: 'clear-table-cell' }),
        setZoom: (zoom) => dispatch({ type: 'set-zoom', zoom }),
        setPan: (pan) => dispatch({ type: 'set-pan', pan }),
        setGrid: (gridSize, snapToGrid) => dispatch({ type: 'set-grid', gridSize, snapToGrid }),
        setDocumentLocked: (locked) => dispatch({ type: 'set-document-locked', locked }),
        markSaving: (revision) => dispatch({ type: 'save-start', revision }),
        markSaved: (revision, serverVersion) => dispatch({ type: 'save-success', revision, serverVersion }),
        markSaveError: (revision, message, retryable = true) =>
          dispatch({ type: 'save-error', revision, message, retryable }),
        markSaveConflict: (message) => dispatch({ type: 'save-conflict', message }),
        applyRemoteChanges: (changes) => dispatch({ type: 'apply-remote-changes', changes }),
        adoptServerVersion: (serverVersion) => dispatch({ type: 'adopt-server-version', serverVersion }),
        markDirty: () => dispatch({ type: 'mark-dirty' }),
        undo: () => dispatch({ type: 'undo' }),
        redo: () => dispatch({ type: 'redo' }),
      },
    }
  })
}

const DesignerStoreContext = createContext<DesignerStoreApi | null>(null)

/**
 * Provides a designer store created from `initial` on mount. Render it with a
 * `key` (e.g. the screen id) to start over with a fresh store.
 */
export function DesignerProvider({ children, initial }: PropsWithChildren<{ initial?: Partial<DesignerSnapshot> }>) {
  const [store] = useState(() => createDesignerStore(initial))
  return createElement(DesignerStoreContext.Provider, { value: store }, children)
}

/** The store of the surrounding `DesignerProvider`, for reading state in event handlers. */
export function useDesignerStoreApi(): DesignerStoreApi {
  const store = useContext(DesignerStoreContext)
  if (!store) throw new Error('useDesignerStoreApi must be used inside a DesignerProvider')
  return store
}

/**
 * Subscribes to the part of the designer state picked by `selector`. Return a
 * primitive or a stored object, or wrap the selector in `useShallow` when it
 * builds a new object.
 */
export function useDesignerStore<T>(selector: (state: DesignerStore) => T): T {
  return useStore(useDesignerStoreApi(), selector)
}

let detachedStore: DesignerStoreApi | null = null

/**
 * Like `useDesignerStore`, but outside a `DesignerProvider` (e.g. a property
 * panel rendered on its own) it reads an empty store instead of throwing.
 */
export function useOptionalDesignerStore<T>(selector: (state: DesignerStore) => T): T {
  const store = useContext(DesignerStoreContext)
  detachedStore ??= createDesignerStore()
  return useStore(store ?? detachedStore, selector)
}

const selectActions = (state: DesignerStore) => state.actions

export function useDesignerActions(): DesignerActions {
  return useDesignerStore(selectActions)
}

/** Parse JSON from the editor without evaluating arbitrary JavaScript. */
export function parseDesignerJson(value: string): DesignerSnapshot {
  const parsed: unknown = JSON.parse(value)
  if (!parsed || typeof parsed !== 'object')
    throw new Error(i18n.t('designer.jsonEditor.errors.mustBeObject', { path: 'JSON' }))
  const document = parsed as { screen?: DesignerScreen | null; widgets?: unknown }
  if (!Array.isArray(document.widgets)) throw new Error(i18n.t('designer.jsonEditor.errors.widgetsRequired'))
  return {
    screen: document.screen ?? null,
    widgets: document.widgets.map((widget) => {
      if (!widget || typeof widget !== 'object' || typeof (widget as { type?: unknown }).type !== 'string')
        throw new Error(i18n.t('designer.jsonEditor.errors.widgetTypeString'))
      return normalizeWidget(widget as DesignerWidget)
    }),
  }
}
