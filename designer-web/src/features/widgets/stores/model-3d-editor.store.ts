import { create } from 'zustand'
import type { Model3DViewportHandle } from '../components/model-3d/Model3DViewport'
import type { GizmoMode } from '../components/model-3d/model-3d-gizmo'
import type {
  Model3DCamera,
  Model3DJointTest,
  Model3DObject,
  Model3DPart,
  Model3DPick,
  Model3DPickMode,
  Model3DVector,
} from '../types'

/** Part of a MODEL_3D widget selected on the canvas or in the Data tab. */
export interface Model3DSelection {
  widgetId: string
  key: string | null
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
  /** Object moved with the gizmo on the canvas, applied by the Data tab (it owns the widget config). */
  pendingObjectChange: { widgetId: string; id: string; change: ObjectChange } | null
  /** Camera left by orbiting a model on the canvas, saved by the canvas (it owns the widget config). */
  pendingCamera: { widgetId: string; camera: Model3DCamera } | null
  setGizmoMode: (mode: GizmoMode) => void
  changeObject: (widgetId: string, id: string, change: ObjectChange) => void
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
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  changeObject: (widgetId, id, change) => set({ pendingObjectChange: { widgetId, id, change } }),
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
  select: (widgetId, key) => set({ selection: { widgetId, key, picking: false, test: AT_REST } }),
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
