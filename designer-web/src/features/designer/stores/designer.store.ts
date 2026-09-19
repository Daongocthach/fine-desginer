import {
  createContext,
  createElement,
  useContext,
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
  error: string | null
  past: DesignerSnapshot[]
  future: DesignerSnapshot[]
}

export type DesignerAction =
  | { type: 'load'; screen: DesignerScreen | null; widgets: DesignerWidget[] }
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
  | { type: 'save-start' }
  | { type: 'save-success' }
  | { type: 'save-error'; message: string }
  | { type: 'undo' }
  | { type: 'redo' }

export interface DesignerActions {
  load: (screen: DesignerScreen | null, widgets: DesignerWidget[]) => void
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
  markSaving: () => void
  markSaved: () => void
  markSaveError: (message: string) => void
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
    widgets: (snapshot.widgets ?? []).map(normalizeWidget),
    selectedIds: [],
    zoom: 1,
    pan: { x: 0, y: 0 },
    gridSize: 10,
    snapToGrid: true,
    saveState: 'idle',
    error: null,
    past: [],
    future: [],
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
  }
}

function clampZoom(value: number): number {
  return Math.min(4, Math.max(0.1, Number.isFinite(value) ? value : 1))
}

export function designerReducer(state: DesignerState, action: DesignerAction): DesignerState {
  switch (action.type) {
    case 'load':
      return {
        ...createInitialDesignerState({ screen: action.screen, widgets: action.widgets }),
        zoom: state.zoom,
        pan: state.pan,
      }
    case 'set-screen':
      return withHistory(state, { screen: action.screen, widgets: state.widgets })
    case 'replace-widgets':
      return withHistory(state, { screen: state.screen, widgets: action.widgets.map(normalizeWidget) })
    case 'add-widget': {
      const widget = normalizeWidget(action.widget)
      return {
        ...withHistory(state, { screen: state.screen, widgets: [...state.widgets, widget] }),
        selectedIds: [widget.id],
      }
    }
    case 'add-widgets': {
      const widgets = action.widgets.map(normalizeWidget)
      if (widgets.length === 0) return state
      return {
        ...withHistory(state, { screen: state.screen, widgets: [...state.widgets, ...widgets] }),
        selectedIds: widgets.map((widget) => widget.id),
      }
    }
    case 'update-widget':
      return withHistory(state, {
        screen: state.screen,
        widgets: state.widgets.map((widget) =>
          widget.id === action.id
            ? normalizeWidget({ ...widget, ...action.patch, config: action.patch.config ?? widget.config })
            : widget,
        ),
      })
    case 'update-widget-config':
      return withHistory(state, {
        screen: state.screen,
        widgets: state.widgets.map((widget) =>
          widget.id === action.id ? { ...widget, config: { ...widget.config, ...action.patch } } : widget,
        ),
      })
    case 'remove-widgets': {
      const ids = new Set(action.ids)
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
    case 'select': {
      const ids = action.ids.filter((id) => state.widgets.some((widget) => widget.id === id))
      return { ...state, selectedIds: action.append ? [...new Set([...state.selectedIds, ...ids])] : ids }
    }
    case 'clear-selection':
      return { ...state, selectedIds: [] }
    case 'set-zoom':
      return { ...state, zoom: clampZoom(action.zoom) }
    case 'set-pan':
      return { ...state, pan: action.pan }
    case 'set-grid':
      return {
        ...state,
        gridSize: action.gridSize === undefined ? state.gridSize : Math.max(1, action.gridSize),
        snapToGrid: action.snapToGrid === undefined ? state.snapToGrid : action.snapToGrid,
      }
    case 'save-start':
      return { ...state, saveState: 'saving', error: null }
    case 'save-success':
      return { ...state, saveState: 'saved', error: null }
    case 'save-error':
      return { ...state, saveState: 'error', error: action.message }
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
      markSaving: () => dispatch({ type: 'save-start' }),
      markSaved: () => dispatch({ type: 'save-success' }),
      markSaveError: (message) => dispatch({ type: 'save-error', message }),
      undo: () => dispatch({ type: 'undo' }),
      redo: () => dispatch({ type: 'redo' }),
    }),
    [],
  )

  const value = useMemo<DesignerStoreValue>(
    () => ({
      state,
      dispatch,
      actions,
      toJson: () => JSON.stringify({ version: 1, screen: state.screen, widgets: state.widgets }, null, 2),
    }),
    [actions, state],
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
