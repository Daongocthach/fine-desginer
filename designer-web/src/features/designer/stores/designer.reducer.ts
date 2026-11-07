import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerWidget, WidgetConfig, WidgetCreateInput, WidgetPatch } from '@/features/widgets/types'
import { DEFAULT_GRID_SIZE, HISTORY_LIMIT, MAX_ZOOM, MIN_ZOOM } from '../constants'
import type { DesignerScreen, DesignerSnapshot } from '../types'
import { applyAutoLayout } from '../utils/auto-layout.utils'
import { GEOMETRY_PRECISION, roundToTenth } from '../utils/precision.utils'
import { resizeTemplateChildren } from '../utils/template-resize.utils'
import { applyTemplateInsets } from '../utils/template-insets.utils'
import { constrainPopupWidget } from '../utils/popup-geometry.utils'
import { applyDesignChanges } from '../utils/collaboration.utils'
import type { DesignChanges } from '../types/collaboration.types'

export type DesignerSaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

export interface DesignerState extends DesignerSnapshot {
  selectedIds: string[]
  /**
   * Cell of a table selected inside the table (each cell is a Text widget).
   * Set only while that table is the single selected widget.
   */
  selectedCell: DesignerSelectedCell | null
  zoom: number
  pan: { x: number; y: number }
  gridSize: number
  snapToGrid: boolean
  saveState: DesignerSaveState
  saveRetryable: boolean
  serverVersion: number
  /**
   * The server rejected a save because the screen changed elsewhere since
   * `serverVersion`. Saving stops until the latest design is loaded, so this
   * editor can never write an outdated widget list over newer changes.
   */
  saveConflict: boolean
  /** Set while the AI assistant applies a proposal; document edits are ignored meanwhile. */
  documentLocked: boolean
  error: string | null
  /**
   * Undo and redo stacks. Snapshots share unchanged widget objects with the
   * document (every edit creates new objects instead of mutating), so an undo
   * step costs one array, not a copy of every widget.
   */
  past: DesignerSnapshot[]
  future: DesignerSnapshot[]
  /**
   * Edit session of the last undoable change (e.g. typing into one property
   * field). Further changes of the same session update the document without a
   * new undo step; any other change, a selection change, undo/redo or
   * `end-history-group` ends it.
   */
  historyGroup: string | null
  /**
   * Increments whenever the document content changes, including reloads, so a
   * save started for an older document can never mark a newer one as saved.
   */
  documentRevision: number
  /**
   * Increments when the document is replaced by a stored design (load, AI
   * apply) rather than edited, so collaboration does not relay it as an edit.
   */
  documentEpoch: number
}

export interface DesignerSelectedCell {
  widgetId: string
  /** Stable cell key of the table (see `tableCellKey`). */
  key: string
}

/** Options of an undoable edit. */
export interface DesignerEditOptions {
  /** Consecutive edits with the same group form one undo step (see `DesignerState.historyGroup`). */
  historyGroup?: string
}

/** Change of one widget inside a batch: `patch` replaces fields, `config` is merged into the config. */
export interface WidgetBatchPatch {
  id: string
  patch?: WidgetPatch
  config?: WidgetConfig
}

/**
 * Several document changes applied as one undo step (align, group, bulk
 * binding, …). Order: patches, then removals (cascading to children that still
 * belong to a removed widget), then additions. `select` replaces the selection.
 */
export interface DesignerChangeSet {
  patches?: WidgetBatchPatch[]
  remove?: string[]
  add?: WidgetCreateInput[]
  select?: string[]
}

export type DesignerAction =
  | { type: 'load'; screen: DesignerScreen | null; widgets: DesignerWidget[] }
  | { type: 'apply-changes'; changes: DesignerChangeSet }
  | { type: 'replace-document'; screen: DesignerScreen | null; widgets: DesignerWidget[] }
  | { type: 'replace-saved-document'; screen: DesignerScreen | null; widgets: DesignerWidget[]; serverVersion: number }
  | { type: 'set-screen'; screen: DesignerScreen | null; historyGroup?: string }
  | { type: 'replace-widgets'; widgets: DesignerWidget[] }
  | { type: 'add-widget'; widget: WidgetCreateInput }
  | { type: 'add-widgets'; widgets: WidgetCreateInput[] }
  | { type: 'update-widget'; id: string; patch: WidgetPatch; historyGroup?: string }
  | { type: 'update-widget-config'; id: string; patch: WidgetConfig; historyGroup?: string }
  | { type: 'end-history-group' }
  | { type: 'remove-widgets'; ids: string[] }
  | { type: 'select'; ids: string[]; append?: boolean }
  | { type: 'clear-selection' }
  | { type: 'select-table-cell'; widgetId: string; key: string }
  | { type: 'clear-table-cell' }
  | { type: 'set-zoom'; zoom: number }
  | { type: 'set-pan'; pan: { x: number; y: number } }
  | { type: 'set-grid'; gridSize?: number; snapToGrid?: boolean }
  | { type: 'set-document-locked'; locked: boolean }
  | { type: 'save-start'; revision: number }
  | { type: 'save-success'; revision: number; serverVersion: number }
  | { type: 'save-error'; revision: number; message: string; retryable?: boolean }
  | { type: 'save-conflict'; message: string }
  | { type: 'apply-remote-changes'; changes: DesignChanges }
  | { type: 'adopt-server-version'; serverVersion: number }
  | { type: 'mark-dirty' }
  | { type: 'undo' }
  | { type: 'redo' }

export function createInitialDesignerState(snapshot: Partial<DesignerSnapshot> = {}): DesignerState {
  return {
    screen: snapshot.screen ?? null,
    widgets: normalizeAndConstrainWidgets(snapshot.widgets ?? [], snapshot.screen ?? null),
    selectedIds: [],
    selectedCell: null,
    zoom: 1,
    pan: { x: 0, y: 0 },
    gridSize: DEFAULT_GRID_SIZE,
    snapToGrid: false,
    saveState: 'idle',
    saveRetryable: true,
    serverVersion: snapshot.screen?.designVersion ?? 1,
    saveConflict: false,
    documentLocked: false,
    error: null,
    past: [],
    future: [],
    historyGroup: null,
    documentRevision: 0,
    documentEpoch: 0,
  }
}

function snapshotOf(state: DesignerState): DesignerSnapshot {
  return { screen: state.screen, widgets: state.widgets }
}

/**
 * Applies a document change that can be undone; clears the redo stack and marks
 * the document dirty. A change of the current `historyGroup` joins its undo step.
 */
function withHistory(state: DesignerState, next: DesignerSnapshot, historyGroup?: string): DesignerState {
  const joinsStep = historyGroup !== undefined && historyGroup === state.historyGroup && state.past.length > 0
  return {
    ...state,
    ...next,
    // Auto-layout containers re-arrange their children after every edit (resize, add, reorder, screen size).
    widgets: applyAutoLayout(
      applyTemplateInsets(resizeTemplateChildren(next.widgets, state.widgets), next.screen?.height),
      next.screen,
      state.widgets,
    ),
    past: joinsStep ? state.past : [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
    future: [],
    historyGroup: historyGroup ?? null,
    saveState: 'dirty',
    saveRetryable: true,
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
  return shallowEqualRecord(left as unknown as Record<string, unknown>, right as unknown as Record<string, unknown>)
}

/** Undo/redo keep the selection, minus widgets that no longer exist. */
function keepExistingIds(ids: readonly string[], widgets: readonly DesignerWidget[]): string[] {
  if (ids.length === 0) return []
  const known = new Set(widgets.map((widget) => widget.id))
  return ids.filter((id) => known.has(id))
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

/** Ids of `ids` plus every widget nested inside one of them. */
export function withDescendantIds(widgets: readonly DesignerWidget[], ids: Iterable<string>): Set<string> {
  const result = new Set(ids)
  let changed = true
  while (changed) {
    changed = false
    for (const widget of widgets) {
      if (widget.parentWidgetId && result.has(widget.parentWidgetId) && !result.has(widget.id)) {
        result.add(widget.id)
        changed = true
      }
    }
  }
  return result
}

function applyChangeSet(state: DesignerState, changes: DesignerChangeSet): DesignerState {
  let widgets = state.widgets
  let changed = false
  if (changes.patches?.length) {
    const byId = new Map(changes.patches.map((item) => [item.id, item]))
    widgets = widgets.map((widget) => {
      const item = byId.get(widget.id)
      if (!item) return widget
      const config = item.config ? { ...widget.config, ...item.config } : (item.patch?.config ?? widget.config)
      const next = normalizeWidget({ ...widget, ...item.patch, config })
      const fieldsChanged =
        Object.keys(item.patch ?? {}).some(
          (key) => !Object.is(widget[key as keyof DesignerWidget], next[key as keyof DesignerWidget]),
        ) || !shallowEqualRecord(widget.config, next.config)
      if (!fieldsChanged) return widget
      changed = true
      return next
    })
  }
  if (changes.remove?.length) {
    const ids = withDescendantIds(widgets, changes.remove)
    const before = widgets.length
    widgets = widgets.filter((widget) => !ids.has(widget.id))
    if (widgets.length !== before) changed = true
  }
  let added: DesignerWidget[] = []
  if (changes.add?.length) {
    added = changes.add.map(normalizeWidget)
    widgets = [...widgets, ...added]
    changed = true
  }
  const known = new Set(widgets.map((widget) => widget.id))
  const requested = changes.select ?? (added.length ? added.map((widget) => widget.id) : state.selectedIds)
  const selectedIds = requested.filter((id) => known.has(id))
  if (!changed) return sameIds(selectedIds, state.selectedIds) ? state : { ...state, selectedIds, historyGroup: null }
  return {
    ...withHistory(state, {
      screen: state.screen,
      widgets: normalizeAndConstrainWidgets(widgets, state.screen, widgets),
    }),
    selectedIds,
  }
}

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(value) ? value : 1))
}

/** Document edits ignored while the document is locked. */
const LOCKED_DOCUMENT_ACTIONS = new Set<DesignerAction['type']>([
  'replace-document',
  'set-screen',
  'replace-widgets',
  'add-widget',
  'add-widgets',
  'update-widget',
  'update-widget-config',
  'remove-widgets',
  'apply-changes',
  'undo',
  'redo',
])

/** Pure designer state transitions. Returns `state` itself when nothing changes. */
export function designerReducer(state: DesignerState, action: DesignerAction): DesignerState {
  if (action.type === 'select-table-cell') {
    if (!state.widgets.some((widget) => widget.id === action.widgetId)) return state
    if (
      state.selectedCell?.widgetId === action.widgetId &&
      state.selectedCell.key === action.key &&
      sameIds(state.selectedIds, [action.widgetId])
    )
      return state
    return {
      ...state,
      selectedIds: [action.widgetId],
      selectedCell: { widgetId: action.widgetId, key: action.key },
      historyGroup: null,
    }
  }
  if (action.type === 'clear-table-cell') {
    return state.selectedCell ? { ...state, selectedCell: null, historyGroup: null } : state
  }
  const next = reduceDocument(state, action)
  // A cell selection only lives while its table is the single selected widget.
  const cell = next.selectedCell
  if (cell && (next.selectedIds.length !== 1 || next.selectedIds[0] !== cell.widgetId)) {
    return { ...next, selectedCell: null }
  }
  return next
}

function reduceDocument(state: DesignerState, action: DesignerAction): DesignerState {
  if (state.documentLocked && LOCKED_DOCUMENT_ACTIONS.has(action.type)) return state
  switch (action.type) {
    case 'load':
      return {
        ...createInitialDesignerState({ screen: action.screen, widgets: action.widgets }),
        zoom: state.zoom,
        pan: state.pan,
        documentRevision: state.documentRevision + 1,
        documentEpoch: state.documentEpoch + 1,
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
        saveConflict: false,
        documentLocked: false,
        documentEpoch: state.documentEpoch + 1,
      }
    case 'set-screen':
      if (shallowEqualScreen(state.screen, action.screen)) return state
      return withHistory(
        state,
        {
          screen: action.screen,
          widgets: normalizeAndConstrainWidgets(state.widgets, action.screen, state.widgets),
        },
        action.historyGroup,
      )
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
      // Popups stay inside their area whatever the patch asks for.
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
      return withHistory(
        state,
        { screen: state.screen, widgets: state.widgets.map((widget) => (widget.id === action.id ? updated : widget)) },
        action.historyGroup,
      )
    }
    case 'update-widget-config': {
      const current = state.widgets.find((widget) => widget.id === action.id)
      if (!current) return state
      const nextConfig = { ...current.config, ...action.patch }
      if (shallowEqualRecord(current.config, nextConfig)) return state
      return withHistory(
        state,
        {
          screen: state.screen,
          widgets: state.widgets.map((widget) =>
            widget.id === action.id ? { ...widget, config: nextConfig } : widget,
          ),
        },
        action.historyGroup,
      )
    }
    case 'apply-changes':
      return applyChangeSet(state, action.changes)
    case 'end-history-group':
      return state.historyGroup === null ? state : { ...state, historyGroup: null }
    case 'remove-widgets': {
      const ids = new Set(action.ids)
      if (!state.widgets.some((widget) => ids.has(widget.id))) return state
      // Removing a widget removes everything nested inside it.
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
      // Edits of another widget start a new undo step; selecting a widget leaves the cell of a table.
      return sameIds(state.selectedIds, selectedIds) && !state.selectedCell
        ? state
        : { ...state, selectedIds, selectedCell: null, historyGroup: null }
    }
    case 'clear-selection':
      return state.selectedIds.length === 0 && !state.selectedCell
        ? state
        : { ...state, selectedIds: [], selectedCell: null, historyGroup: null }
    case 'set-zoom': {
      const zoom = clampZoom(action.zoom)
      return zoom === state.zoom ? state : { ...state, zoom }
    }
    case 'set-pan':
      return { ...state, pan: action.pan }
    case 'set-grid':
      return {
        ...state,
        gridSize:
          action.gridSize === undefined || !Number.isFinite(action.gridSize)
            ? state.gridSize
            : Math.max(GEOMETRY_PRECISION, roundToTenth(action.gridSize)),
        snapToGrid: action.snapToGrid === undefined ? state.snapToGrid : action.snapToGrid,
      }
    case 'set-document-locked':
      return state.documentLocked === action.locked ? state : { ...state, documentLocked: action.locked }
    case 'save-start':
      return { ...state, saveState: 'saving', error: null, saveRetryable: true }
    // A response for an older revision means the document changed meanwhile: it stays dirty and is saved again.
    // The version never goes back: a collaborator's newer save may have been adopted meanwhile.
    case 'save-success': {
      const serverVersion = Math.max(state.serverVersion, action.serverVersion)
      return state.documentRevision === action.revision
        ? { ...state, saveState: 'saved', serverVersion, error: null, saveRetryable: true }
        : { ...state, saveState: 'dirty', serverVersion, error: null, saveRetryable: true }
    }
    case 'save-error':
      return state.documentRevision === action.revision
        ? {
            ...state,
            saveState: 'error',
            error: action.message,
            saveRetryable: action.retryable ?? true,
          }
        : state
    // Unlike other errors this does not depend on the revision: every edit is based on the outdated version.
    case 'save-conflict':
      return { ...state, saveState: 'error', saveConflict: true, error: action.message, saveRetryable: false }
    // Changes another editor made (relayed by the collaboration socket). They
    // are not an undo step of this editor and do not make it save: the other
    // editor saves them. Undo/redo snapshots get them too, so undoing a local
    // edit never reverts someone else's work.
    case 'apply-remote-changes': {
      const changes = {
        ...action.changes,
        add: action.changes.add?.map((widget) => normalizeWidget(widget)),
      }
      const next = applyDesignChanges(snapshotOf(state), changes)
      if (next.widgets === state.widgets && next.screen === state.screen) return state
      return {
        ...state,
        screen: next.screen,
        widgets: next.widgets,
        selectedIds: keepExistingIds(state.selectedIds, next.widgets),
        past: state.past.map((snapshot) => applyDesignChanges(snapshot, changes)),
        future: state.future.map((snapshot) => applyDesignChanges(snapshot, changes)),
      }
    }
    // The stored version was written by a collaborator whose changes this editor already shows.
    case 'adopt-server-version':
      return action.serverVersion > state.serverVersion ? { ...state, serverVersion: action.serverVersion } : state
    // Changes of a collaborator who left before saving them: this editor saves them.
    case 'mark-dirty':
      return state.documentLocked
        ? state
        : {
            ...state,
            saveState: 'dirty',
            saveRetryable: true,
            error: null,
            documentRevision: state.documentRevision + 1,
          }
    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return {
        ...state,
        ...previous,
        past: state.past.slice(0, -1),
        future: [snapshotOf(state), ...state.future].slice(0, HISTORY_LIMIT),
        historyGroup: null,
        selectedIds: keepExistingIds(state.selectedIds, previous.widgets),
        saveState: 'dirty',
        saveRetryable: true,
        documentRevision: state.documentRevision + 1,
      }
    }
    case 'redo': {
      const next = state.future[0]
      if (!next) return state
      return {
        ...state,
        ...next,
        past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        historyGroup: null,
        selectedIds: keepExistingIds(state.selectedIds, next.widgets),
        saveState: 'dirty',
        saveRetryable: true,
        documentRevision: state.documentRevision + 1,
      }
    }
    default:
      return state
  }
}
