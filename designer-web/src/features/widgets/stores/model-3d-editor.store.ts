import { create } from 'zustand'
import type { Model3DViewportHandle } from '../components/model-3d/Model3DViewport'
import type { GizmoMode } from '../components/model-3d/model-3d-gizmo'
import type {
  Model3DCamera,
  Model3DJointTest,
  Model3DObject,
  Model3DObjectChange,
  Model3DPart,
  Model3DPartStyle,
  Model3DPick,
  Model3DPickMode,
  Model3DVector,
} from '../types'

/** Part of a MODEL_3D widget selected on the canvas or in the Data tab. */
export interface Model3DSelection {
  widgetId: string
  /** Primary selection: the part or object the inspector edits (the last one clicked). */
  key: string | null
  /** Every selected part or object (Ctrl/Shift-click adds); `key` is one of them. */
  keys: string[]
  /** The next click on the model places the joint origin of `key` (`cylinder`: and its axis); `false` when not picking. */
  picking: Model3DPickMode | false
  test: Model3DJointTest
}

interface Model3DEditorState {
  /** Part trees of the models shown on the canvas, by widget id. */
  trees: Record<string, Model3DPart[]>
  /** Camera commands of the canvas viewports, by widget id. */
  handles: Record<string, Model3DViewportHandle>
  /** Widget whose model the mouse orbits and picks on the canvas (double-click). */
  interactiveWidgetId: string | null
  selection: Model3DSelection | null
  /** Joint origin (and axis) picked on the model, applied by the Data tab (it owns the widget config). */
  pendingPivot: { widgetId: string; key: string; point: Model3DPick['point']; axis?: Model3DVector } | null
  /** What the gizmo on a selected scene object does. */
  gizmoMode: GizmoMode
  /** Objects moved with the gizmo or dragged on the canvas, applied by the Data tab (it owns the widget config). */
  pendingObjectChange: { widgetId: string; changes: Model3DObjectChange[] } | null
  /** Camera left by orbiting a model on the canvas, saved by the canvas (it owns the widget config). */
  pendingCamera: { widgetId: string; camera: Model3DCamera } | null
  /** Part under the pointer in the 3D editor's part list, outlined in the scene. */
  hover: { widgetId: string; key: string } | null
  /** Part shown alone in the 3D editor (its siblings and theirs up the tree are hidden; not saved). */
  isolated: { widgetId: string; key: string } | null
  /** What a left drag does in the 3D editor: orbit the camera or pan it. */
  navigation: Model3DNavigation
  /** Part settings copied in the 3D editor (look, axis, limits, motion time). */
  clipboard: Model3DPartStyle | null
  /** Scene objects copied in the 3D editor (pasted into any MODEL_3D widget with new ids; bindings excluded). */
  objectClipboard: Model3DObject[] | null
  setHover: (widgetId: string, key: string | null) => void
  setIsolated: (widgetId: string, key: string | null) => void
  setNavigation: (navigation: Model3DNavigation) => void
  setClipboard: (style: Model3DPartStyle | null) => void
  setObjectClipboard: (objects: Model3DObject[] | null) => void
  /** Adds a part or object to the selection, or takes it out when already in it. */
  toggleSelect: (widgetId: string, key: string) => void
  /** Selects these parts or objects (the last is the primary one). */
  selectMany: (widgetId: string, keys: readonly string[]) => void
  setGizmoMode: (mode: GizmoMode) => void
  changeObjects: (widgetId: string, changes: Model3DObjectChange[]) => void
  clearPendingObjectChange: () => void
  changeCamera: (widgetId: string, camera: Model3DCamera) => void
  clearPendingCamera: () => void
  setTree: (widgetId: string, tree: Model3DPart[]) => void
  setHandle: (widgetId: string, handle: Model3DViewportHandle | null) => void
  setInteractive: (widgetId: string | null) => void
  select: (widgetId: string, key: string | null) => void
  setPicking: (widgetId: string, picking: Model3DPickMode | false) => void
  setTest: (widgetId: string, test: Model3DJointTest) => void
  pickPivot: (widgetId: string, point: Model3DPick['point'], axis?: Model3DVector) => void
  clearPendingPivot: () => void
}

const AT_REST: Model3DJointTest = { angle: 0, move: 0 }

export type Model3DNavigation = 'orbit' | 'pan'

export type ObjectChange = Pick<Model3DObject, 'position' | 'rotation' | 'size'>

/**
 * Designer state shared by a MODEL_3D widget on the canvas and its Data tab:
 * clicking a part on the model selects it in the sidebar (and back), the
 * joint marker, the joint origin pick and the motion preview.
 */
export const useModel3DEditorStore = create<Model3DEditorState>()((set) => ({
  trees: {},
  handles: {},
  interactiveWidgetId: null,
  selection: null,
  pendingPivot: null,
  gizmoMode: 'translate',
  pendingObjectChange: null,
  pendingCamera: null,
  hover: null,
  isolated: null,
  navigation: 'orbit',
  clipboard: null,
  objectClipboard: null,
  setHover: (widgetId, key) =>
    set((state) => {
      if (!key) return state.hover?.widgetId === widgetId ? { hover: null } : {}
      return state.hover?.widgetId === widgetId && state.hover.key === key ? {} : { hover: { widgetId, key } }
    }),
  setIsolated: (widgetId, key) => set({ isolated: key ? { widgetId, key } : null }),
  setNavigation: (navigation) => set({ navigation }),
  setClipboard: (clipboard) => set({ clipboard }),
  setObjectClipboard: (objectClipboard) => set({ objectClipboard }),
  toggleSelect: (widgetId, key) =>
    set((state) => {
      const current = state.selection?.widgetId === widgetId ? state.selection.keys : []
      const keys = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
      return { selection: { widgetId, key: keys.at(-1) ?? null, keys, picking: false, test: AT_REST } }
    }),
  selectMany: (widgetId, keys) =>
    set({ selection: { widgetId, key: keys.at(-1) ?? null, keys: [...keys], picking: false, test: AT_REST } }),
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  changeObjects: (widgetId, changes) =>
    set((state) => {
      const pending = state.pendingObjectChange?.widgetId === widgetId ? state.pendingObjectChange.changes : []
      return { pendingObjectChange: { widgetId, changes: [...pending, ...changes] } }
    }),
  clearPendingObjectChange: () => set({ pendingObjectChange: null }),
  changeCamera: (widgetId, camera) => set({ pendingCamera: { widgetId, camera } }),
  clearPendingCamera: () => set({ pendingCamera: null }),
  setTree: (widgetId, tree) => set((state) => ({ trees: { ...state.trees, [widgetId]: tree } })),
  setHandle: (widgetId, handle) =>
    set((state) => {
      const handles = { ...state.handles }
      if (handle) handles[widgetId] = handle
      else delete handles[widgetId]
      return { handles }
    }),
  setInteractive: (widgetId) => set({ interactiveWidgetId: widgetId }),
  select: (widgetId, key) =>
    set({ selection: { widgetId, key, keys: key ? [key] : [], picking: false, test: AT_REST } }),
  setPicking: (widgetId, picking) =>
    set((state) =>
      state.selection?.widgetId === widgetId && state.selection.key
        ? { selection: { ...state.selection, picking } }
        : {},
    ),
  setTest: (widgetId, test) =>
    set((state) => (state.selection?.widgetId === widgetId ? { selection: { ...state.selection, test } } : {})),
  pickPivot: (widgetId, point, axis) =>
    set((state) => {
      const selection = state.selection
      if (selection?.widgetId !== widgetId || !selection.key) return {}
      return {
        selection: { ...selection, picking: false },
        pendingPivot: { widgetId, key: selection.key, point, ...(axis ? { axis } : {}) },
      }
    }),
  clearPendingPivot: () => set({ pendingPivot: null }),
}))

/** Selection of one widget, or `null` when another widget (or nothing) is selected. */
export function selectionOf(state: Model3DEditorState, widgetId: string): Model3DSelection | null {
  return state.selection?.widgetId === widgetId ? state.selection : null
}
