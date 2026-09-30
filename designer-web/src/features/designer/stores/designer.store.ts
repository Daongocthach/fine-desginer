import {
  createContext,
  createElement,
  useContext,
  useCallback,
  useMemo,
  useReducer,
  type Dispatch,
  type PropsWithChildren,
} from 'react'
import {
  normalizeWidget,
  type DesignerScreen,
  type DesignerSnapshot,
  type DesignerWidget,
  type WidgetConfig,
  type WidgetCreateInput,
  type WidgetPatch,
} from '../designer.types'

export type DesignerSaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

export interface DesignerState extends DesignerSnapshot {
  selectedIds: string[]
  zoom: number
  pan: { x: number; y: number }
  gridSize: number
  snapToGrid: boolean
  saveState: DesignerSaveState
  serverVersion: number
  documentLocked: boolean
  error: string | null
  past: DesignerSnapshot[]
  future: DesignerSnapshot[]
  /** Increments only when persisted document content changes. */
  documentRevision: number
}

export type DesignerAction =
  | { type: 'load'; screen: DesignerScreen | null; widgets: DesignerWidget[] }
  | { type: 'replace-document'; screen: DesignerScreen | null; widgets: DesignerWidget[] }
  | {
      type: 'replace-saved-document'
      screen: DesignerScreen | null
      widgets: DesignerWidget[]
      serverVersion: number
    }
  | { type: 'set-screen'; screen: DesignerScreen | null }
  | { type: 'replace-widgets'; widgets: DesignerWidget[] }
  | { type: 'add-widget'; widget: WidgetCreateInput }
  | { type: 'add-widgets'; widgets: WidgetCreateInput[] }
  | { type: 'update-widget'; id: string; patch: WidgetPatch }
  | { type: 'update-widget-config'; id: string; patch: WidgetConfig }
  | { type: 'remove-widgets'; ids: string[] }
  | { type: 'select'; ids: string[]; append?: boolean }
  | { type: 'clear-selection' }
  | { type: 'set-zoom'; zoom: number }
  | { type: 'set-pan'; pan: { x: number; y: number } }
  | { type: 'set-grid'; gridSize?: number; snapToGrid?: boolean }
  | { type: 'set-document-locked'; locked: boolean }
  | { type: 'save-start'; revision: number }
  | { type: 'save-success'; revision: number; serverVersion: number }
  | { type: 'save-error'; revision: number; message: string }
  | { type: 'undo' }
  | { type: 'redo' }

export interface DesignerActions {
  load: (screen: DesignerScreen | null, widgets: DesignerWidget[]) => void
  replaceDocument: (screen: DesignerScreen | null, widgets: DesignerWidget[]) => void
  replaceSavedDocument: (screen: DesignerScreen | null, widgets: DesignerWidget[], serverVersion: number) => void
  setScreen: (screen: DesignerScreen | null) => void
  replaceWidgets: (widgets: DesignerWidget[]) => void
  addWidget: (widget: WidgetCreateInput) => void
  addWidgets: (widgets: WidgetCreateInput[]) => void
  updateWidget: (id: string, patch: WidgetPatch) => void
  updateWidgetConfig: (id: string, patch: WidgetConfig) => void
  removeWidgets: (ids: string[]) => void
  select: (ids: string[], append?: boolean) => void
  clearSelection: () => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  setGrid: (gridSize?: number, snapToGrid?: boolean) => void
  setDocumentLocked: (locked: boolean) => void
  markSaving: (revision: number) => void
  markSaved: (revision: number, serverVersion: number) => void
  markSaveError: (revision: number, message: string) => void
  undo: () => void
  redo: () => void
}

export interface DesignerStoreValue {
  state: DesignerState
  dispatch: Dispatch<DesignerAction>
  actions: DesignerActions
  toJson: () => string
}

export function createInitialDesignerState(snapshot: Partial<DesignerSnapshot> = {}): DesignerState {
  return {
    screen: snapshot.screen ?? null,
    widgets: normalizeAndConstrainWidgets(snapshot.widgets ?? [], snapshot.screen ?? null),
    selectedIds: [],
    zoom: 1,
    pan: { x: 0, y: 0 },
    gridSize: 10,
    snapToGrid: true,
    saveState: 'idle',
    serverVersion: snapshot.screen?.designVersion ?? 1,
    documentLocked: false,
    error: null,
    past: [],
    future: [],
    documentRevision: 0,
  }
}

function snapshotOf(state: DesignerState): DesignerSnapshot {
  return { screen: state.screen, widgets: state.widgets }
}

function cloneSnapshot(snapshot: DesignerSnapshot): DesignerSnapshot {
  return {
    screen: snapshot.screen
      ? { ...snapshot.screen, config: snapshot.screen.config ? { ...snapshot.screen.config } : undefined }
      : null,
    widgets: snapshot.widgets.map((widget) => ({
      ...widget,
      config: { ...widget.config },
      bindings: widget.bindings ? [...widget.bindings] : [],
      actions: widget.actions ? [...widget.actions] : [],
    })),
  }
}

function withHistory(state: DesignerState, next: DesignerSnapshot): DesignerState {
  return {
    ...state,
    ...next,
    past: [...state.past, cloneSnapshot(snapshotOf(state))].slice(-100),
    future: [],
    saveState: 'dirty',
    error: null,
    documentRevision: state.documentRevision + 1,
  }
}

function shallowEqualRecord(left: Record<string, unknown>, right: Record<string, unknown>): boolean {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => Object.is(left[key], right[key]))
}

function shallowEqualScreen(left: DesignerScreen | null, right: DesignerScreen | null): boolean {
  if (left === right) return true
  if (!left || !right) return false
  const leftRecord = left as unknown as Record<string, unknown>
  const rightRecord = right as unknown as Record<string, unknown>
  return shallowEqualRecord(leftRecord, rightRecord)
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

/**
 * Widgets listed in `normalizedWidgets` came from the current state and are
 * already normalized, so they keep their identity. Memoized renderers can then
 * skip every widget that a replace did not touch.
 */
function normalizeAndConstrainWidgets(
  widgets: Array<DesignerWidget | WidgetCreateInput>,
  screen: DesignerScreen | null,
  normalizedWidgets: readonly DesignerWidget[] = [],
): DesignerWidget[] {
  const known = new Set<DesignerWidget | WidgetCreateInput>(normalizedWidgets)
  const normalized = widgets.map((widget) => (known.has(widget) ? (widget as DesignerWidget) : normalizeWidget(widget)))
  return normalized.map((widget) => constrainPopupWidget(widget, normalized, screen))
}

function constrainPopupWidget(
  widget: DesignerWidget,
  widgets: DesignerWidget[],
  screen: DesignerScreen | null,
): DesignerWidget {
  if (widget.type.toUpperCase() !== 'POPUP' || !screen) return widget
  const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
  const owner = parent
    ? {
        x: Math.max(0, parent.x),
        y: Math.max(0, parent.y),
        width: Math.max(0, Math.min(screen.width, parent.x + parent.width) - Math.max(0, parent.x)),
        height: Math.max(0, Math.min(screen.height, parent.y + parent.height) - Math.max(0, parent.y)),
      }
    : { x: 0, y: 0, width: screen.width, height: screen.height }
  const width = Math.min(Math.max(20, widget.width), owner.width)
  const height = Math.min(Math.max(20, widget.height), owner.height)
  const x = Math.max(owner.x, Math.min(widget.x, owner.x + owner.width - width))
  const y = Math.max(owner.y, Math.min(widget.y, owner.y + owner.height - height))
  if (widget.x === x && widget.y === y && widget.width === width && widget.height === height && widget.rotation === 0)
    return widget
  return { ...widget, x, y, width, height, rotation: 0 }
}

function clampZoom(value: number): number {
  return Math.min(4, Math.max(0.1, Number.isFinite(value) ? value : 1))
}

const LOCKED_DOCUMENT_ACTIONS = new Set<DesignerAction['type']>([
  'replace-document',
  'set-screen',
  'replace-widgets',
  'add-widget',
  'add-widgets',
  'update-widget',
  'update-widget-config',
  'remove-widgets',
  'undo',
  'redo',
])

export function designerReducer(state: DesignerState, action: DesignerAction): DesignerState {
  if (state.documentLocked && LOCKED_DOCUMENT_ACTIONS.has(action.type)) return state
  switch (action.type) {
    case 'load':
      return {
        ...createInitialDesignerState({ screen: action.screen, widgets: action.widgets }),
        zoom: state.zoom,
        pan: state.pan,
      }
    case 'replace-document':
      return withHistory(state, {
        screen: action.screen,
        widgets: normalizeAndConstrainWidgets(action.widgets, action.screen),
      })
    case 'replace-saved-document':
      return {
        ...withHistory(state, {
          screen: action.screen,
          widgets: normalizeAndConstrainWidgets(action.widgets, action.screen),
        }),
        saveState: 'saved',
        serverVersion: action.serverVersion,
        documentLocked: false,
      }
    case 'set-screen':
      if (shallowEqualScreen(state.screen, action.screen)) return state
      return withHistory(state, {
        screen: action.screen,
        widgets: normalizeAndConstrainWidgets(state.widgets, action.screen),
      })
    case 'replace-widgets':
      return withHistory(state, {
        screen: state.screen,
        widgets: normalizeAndConstrainWidgets(action.widgets, state.screen, state.widgets),
      })
    case 'add-widget': {
      const normalized = normalizeWidget(action.widget)
      const widget = constrainPopupWidget(normalized, [...state.widgets, normalized], state.screen)
      return {
        ...withHistory(state, { screen: state.screen, widgets: [...state.widgets, widget] }),
        selectedIds: [widget.id],
      }
    }
    case 'add-widgets': {
      const normalized = action.widgets.map(normalizeWidget)
      const allWidgets = [...state.widgets, ...normalized]
      const widgets = normalized.map((widget) => constrainPopupWidget(widget, allWidgets, state.screen))
      if (widgets.length === 0) return state
      return {
        ...withHistory(state, { screen: state.screen, widgets: [...state.widgets, ...widgets] }),
        selectedIds: widgets.map((widget) => widget.id),
      }
    }
    case 'update-widget': {
      const current = state.widgets.find((widget) => widget.id === action.id)
      if (!current) return state
      const normalized = normalizeWidget({ ...current, ...action.patch, config: action.patch.config ?? current.config })
      const updated = constrainPopupWidget(
        normalized,
        state.widgets.map((widget) => (widget.id === action.id ? normalized : widget)),
        state.screen,
      )
      const changed = Object.keys(action.patch).some((key) => {
        const field = key as keyof DesignerWidget
        return !Object.is(current[field], updated[field])
      })
      if (!changed) return state
      return withHistory(state, {
        screen: state.screen,
        widgets: state.widgets.map((widget) => (widget.id === action.id ? updated : widget)),
      })
    }
    case 'update-widget-config': {
      const current = state.widgets.find((widget) => widget.id === action.id)
      if (!current) return state
      const nextConfig = { ...current.config, ...action.patch }
      if (shallowEqualRecord(current.config, nextConfig)) return state
      return withHistory(state, {
        screen: state.screen,
        widgets: state.widgets.map((widget) => (widget.id === action.id ? { ...widget, config: nextConfig } : widget)),
      })
    }
    case 'remove-widgets': {
      const ids = new Set(action.ids)
      if (!state.widgets.some((widget) => ids.has(widget.id))) return state
      let changed = true
      while (changed) {
        changed = false
        for (const widget of state.widgets) {
          if (widget.parentWidgetId && ids.has(widget.parentWidgetId) && !ids.has(widget.id)) {
            ids.add(widget.id)
            changed = true
          }
        }
      }
      return {
        ...withHistory(state, { screen: state.screen, widgets: state.widgets.filter((widget) => !ids.has(widget.id)) }),
        selectedIds: state.selectedIds.filter((id) => !ids.has(id)),
      }
    }
    // Selection and zoom are dispatched on every tap and gesture. Returning the
    // same state when nothing changes keeps every store consumer from re-rendering.
    case 'select': {
      const known = new Set(state.widgets.map((widget) => widget.id))
      const ids = action.ids.filter((id) => known.has(id))
      const selectedIds = action.append ? [...new Set([...state.selectedIds, ...ids])] : ids
      return sameIds(state.selectedIds, selectedIds) ? state : { ...state, selectedIds }
    }
    case 'clear-selection':
      return state.selectedIds.length === 0 ? state : { ...state, selectedIds: [] }
    case 'set-zoom': {
      const zoom = clampZoom(action.zoom)
      return zoom === state.zoom ? state : { ...state, zoom }
    }
    case 'set-pan':
      return { ...state, pan: action.pan }
    case 'set-grid':
      return {
        ...state,
        gridSize: action.gridSize === undefined ? state.gridSize : Math.max(1, action.gridSize),
        snapToGrid: action.snapToGrid === undefined ? state.snapToGrid : action.snapToGrid,
      }
    case 'set-document-locked':
      return { ...state, documentLocked: action.locked }
    case 'save-start':
      return { ...state, saveState: 'saving', error: null }
    case 'save-success':
      return state.documentRevision === action.revision
        ? { ...state, saveState: 'saved', serverVersion: action.serverVersion, error: null }
        : { ...state, saveState: 'dirty', serverVersion: action.serverVersion, error: null }
    case 'save-error':
      return state.documentRevision === action.revision
        ? { ...state, saveState: 'error', error: action.message }
        : state
    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return {
        ...state,
        ...cloneSnapshot(previous),
        past: state.past.slice(0, -1),
        future: [cloneSnapshot(snapshotOf(state)), ...state.future].slice(0, 100),
        selectedIds: [],
        saveState: 'dirty',
        documentRevision: state.documentRevision + 1,
      }
    }
    case 'redo': {
      const next = state.future[0]
      if (!next) return state
      return {
        ...state,
        ...cloneSnapshot(next),
        past: [...state.past, cloneSnapshot(snapshotOf(state))].slice(-100),
        future: state.future.slice(1),
        selectedIds: [],
        saveState: 'dirty',
        documentRevision: state.documentRevision + 1,
      }
    }
    default:
      return state
  }
}

const DesignerContext = createContext<DesignerStoreValue | null>(null)

export function DesignerProvider({ children, initial }: PropsWithChildren<{ initial?: Partial<DesignerSnapshot> }>) {
  const [state, dispatch] = useReducer(designerReducer, initial, createInitialDesignerState)
  const actions = useMemo<DesignerActions>(
    () => ({
      load: (screen, widgets) => dispatch({ type: 'load', screen, widgets }),
      replaceDocument: (screen, widgets) => dispatch({ type: 'replace-document', screen, widgets }),
      replaceSavedDocument: (screen, widgets, serverVersion) =>
        dispatch({ type: 'replace-saved-document', screen, widgets, serverVersion }),
      setScreen: (screen) => dispatch({ type: 'set-screen', screen }),
      replaceWidgets: (widgets) => dispatch({ type: 'replace-widgets', widgets }),
      addWidget: (widget) => dispatch({ type: 'add-widget', widget }),
      addWidgets: (widgets) => dispatch({ type: 'add-widgets', widgets }),
      updateWidget: (id, patch) => dispatch({ type: 'update-widget', id, patch }),
      updateWidgetConfig: (id, patch) => dispatch({ type: 'update-widget-config', id, patch }),
      removeWidgets: (ids) => dispatch({ type: 'remove-widgets', ids }),
      select: (ids, append) => dispatch({ type: 'select', ids, append }),
      clearSelection: () => dispatch({ type: 'clear-selection' }),
      setZoom: (zoom) => dispatch({ type: 'set-zoom', zoom }),
      setPan: (pan) => dispatch({ type: 'set-pan', pan }),
      setGrid: (gridSize, snapToGrid) => dispatch({ type: 'set-grid', gridSize, snapToGrid }),
      setDocumentLocked: (locked) => dispatch({ type: 'set-document-locked', locked }),
      markSaving: (revision) => dispatch({ type: 'save-start', revision }),
      markSaved: (revision, serverVersion) => dispatch({ type: 'save-success', revision, serverVersion }),
      markSaveError: (revision, message) => dispatch({ type: 'save-error', revision, message }),
      undo: () => dispatch({ type: 'undo' }),
      redo: () => dispatch({ type: 'redo' }),
    }),
    [],
  )

  const toJson = useCallback(
    () => JSON.stringify({ version: 1, screen: state.screen, widgets: state.widgets }, null, 2),
    [state.screen, state.widgets],
  )

  const value = useMemo<DesignerStoreValue>(
    () => ({
      state,
      dispatch,
      actions,
      toJson,
    }),
    [actions, state, toJson],
  )

  return createElement(DesignerContext.Provider, { value }, children)
}

export function useDesignerStore(): DesignerStoreValue {
  const value = useContext(DesignerContext)
  if (!value) throw new Error('useDesignerStore must be used inside a DesignerProvider')
  return value
}

/** Parse JSON from the editor without evaluating arbitrary JavaScript. */
export function parseDesignerJson(value: string): DesignerSnapshot {
  const parsed: unknown = JSON.parse(value)
  if (!parsed || typeof parsed !== 'object') throw new Error('JSON phải là một object')
  const document = parsed as { screen?: DesignerScreen | null; widgets?: unknown }
  if (!Array.isArray(document.widgets)) throw new Error('JSON phải có thuộc tính widgets dạng mảng')
  return {
    screen: document.screen ?? null,
    widgets: document.widgets.map((widget) => {
      if (!widget || typeof widget !== 'object' || typeof (widget as { type?: unknown }).type !== 'string')
        throw new Error('Mỗi widget phải có type dạng chuỗi')
      return normalizeWidget(widget as DesignerWidget)
    }),
  }
}
