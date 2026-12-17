import { AlertTriangle, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStableCallback } from '@/hooks/useStableCallback'
import type {
  Model3DCamera,
  Model3DLabelValues,
  Model3DObjectChange,
  Model3DObjectValues,
  Model3DPart,
  Model3DPartValues,
  Model3DPick,
  Model3DSettings,
  Model3DVector,
  Model3DView,
} from '../../types'
import type { Model3DFocusOptions } from './model-3d-camera-tween'
import type { GizmoMode } from './model-3d-gizmo'
import { Model3DScene, supportsWebGL } from './model-3d-scene'

/** Camera commands of an interactive viewport (viewer dialog toolbar and runtime FOCUS_3D). */
export interface Model3DViewportHandle {
  setView: (view: Model3DView) => void
  fit: () => void
  /** Turns the camera on a part (key, unique node name, or `object:<id>`) and zooms to it. */
  focus: (key: string, options?: Model3DFocusOptions) => void
  /** Returns the camera to the saved view (or fits the whole model when none is saved). */
  home: (options?: Pick<Model3DFocusOptions, 'animate' | 'duration'>) => void
  getCamera: () => Model3DCamera
  /** Part or object under a client position (context menu of the 3D editor). */
  pickAt: (clientX: number, clientY: number) => Model3DPick | null
  /** Floor point under a client position, snapped to the grid (where a dropped component lands). */
  floorPointAt: (clientX: number, clientY: number) => Model3DVector | null
}

export interface Model3DViewportProps {
  /** Absolute URL of the model file; the empty grid when missing. */
  url?: string
  settings: Model3DSettings
  /** Orbit, zoom and pan with the mouse/touch. */
  interactive: boolean
  /** Tag-driven part values (colour, visibility, angle, spin) by part key. */
  partValues?: Record<string, Model3DPartValues>
  /** Tag-driven label values (value, colour) by label id. */
  labelValues?: Record<string, Model3DLabelValues>
  /** Parts and objects outlined in the scene (key paths, `object:<id>`). */
  highlightParts?: readonly string[]
  /** Part outlined as hovered (3D editor part list). */
  hoverPart?: string | null
  /** What a left drag does (interactive viewports). */
  navigation?: 'orbit' | 'pan'
  /** Part whose joint (origin and axis) is marked in the scene. */
  jointPart?: string | null
  /** Clicks also fit the round face under them (`Model3DPick.cylinder`). */
  fitCylinder?: boolean
  /** A click on the model; `null` for empty space. */
  onPick?: (pick: Model3DPick | null) => void
  /**
   * Runtime: parts addressed one by one; the meshes of all other parts are
   * merged after loading (fewer draw calls). Unset keeps every mesh.
   */
  mergeStatic?: readonly string[]
  /** Tag-driven scene object values by object id. */
  objectValues?: Record<string, Model3DObjectValues>
  /** Object with move/rotate/scale handles (interactive viewports). */
  gizmo?: { id: string | null; mode: GizmoMode }
  /** Objects were moved, turned or resized with the gizmo or dragged on the floor. */
  onObjectChange?: (changes: Model3DObjectChange[]) => void
  /** A floor drag started on an object. */
  onObjectGrab?: (id: string) => void
  /** Presses on scene objects drag them on the floor (needs `onObjectChange`). */
  objectDrag?: boolean
  /** Part under the pointer (client position); hovering is on while this is set. */
  onHover?: (pick: Model3DPick | null, clientX: number, clientY: number) => void
  onPartsChange?: (parts: Model3DPart[]) => void
  onCameraChange?: (camera: Model3DCamera) => void
  onReady?: (handle: Model3DViewportHandle | null) => void
  /** Fires `true` once the scene and its model (if any) are loaded and oriented, `false` while loading/unmounted. */
  onModelReady?: (ready: boolean) => void
  /** Lighter drawing for weak runtime panels (see `Model3DSceneOptions.lowPower`); fixed per scene. */
  lowPower?: boolean
}

/**
 * Outcome of the last finished load; a different `url` or scene than the current one
 * means loading (a new scene, e.g. leaving edit mode, loads the model again).
 */
type LoadResult = { scene: Model3DScene; url: string } & ({ status: 'ready' } | { status: 'error'; message: string })

/**
 * three.js view of a MODEL_3D widget: grid, axes and the model with the saved
 * camera, part overrides and display options. Loaded lazily (three.js is large).
 */
export function Model3DViewport({
  url,
  settings,
  interactive,
  partValues,
  labelValues,
  highlightParts,
  hoverPart = null,
  navigation = 'orbit',
  jointPart = null,
  fitCylinder = false,
  onPick,
  onHover,
  objectValues,
  mergeStatic,
  gizmo,
  onObjectChange,
  onObjectGrab,
  objectDrag = true,
  onPartsChange,
  onCameraChange,
  onReady,
  onModelReady,
  lowPower = false,
}: Model3DViewportProps) {
  const { t } = useTranslation()
  const [scene, setScene] = useState<Model3DScene | null>(null)
  const [webglError, setWebglError] = useState(() => !supportsWebGL())
  const [result, setResult] = useState<LoadResult | null>(null)
  const cameraChanged = useStableCallback((camera: Model3DCamera) => onCameraChange?.(camera))
  const partsChanged = useStableCallback((parts: Model3DPart[]) => onPartsChange?.(parts))
  const ready = useStableCallback((handle: Model3DViewportHandle | null) => onReady?.(handle))
  const modelReady = useStableCallback((isReady: boolean) => onModelReady?.(isReady))
  const picked = useStableCallback((pick: Model3DPick | null) => onPick?.(pick))
  const hovered = useStableCallback((pick: Model3DPick | null, x: number, y: number) => onHover?.(pick, x, y))
  const hoverEnabled = Boolean(onHover)
  const objectChanged = useStableCallback((changes: Model3DObjectChange[]) => onObjectChange?.(changes))
  const objectGrabbed = useStableCallback((id: string) => onObjectGrab?.(id))

  // One scene per mounted container; `interactive` is fixed for its lifetime.
  const containerRef = useCallback(
    (container: HTMLDivElement | null) => {
      if (!container || webglError) return
      let created: Model3DScene
      try {
        created = new Model3DScene(container, {
          interactive,
          lowPower,
          onCameraChange: cameraChanged,
          onPick: picked,
          onHover: hovered,
          onObjectChange: objectChanged,
          onObjectGrab: objectGrabbed,
        })
      } catch {
        setWebglError(true)
        return
      }
      setScene(created)
      ready({
        setView: (view) => created.setView(view),
        fit: () => created.fit(),
        focus: (key, options) => created.focus(key, options),
        home: (options) => created.home(options),
        getCamera: () => created.getCamera(),
        pickAt: (x, y) => created.pickAt(x, y),
        floorPointAt: (x, y) => created.objectEditing?.floorPointAt(x, y) ?? null,
      })
      return () => {
        ready(null)
        created.dispose()
        setScene(null)
      }
    },
    [cameraChanged, hovered, interactive, lowPower, objectChanged, objectGrabbed, picked, ready, webglError],
  )

  const { modelFormat, modelName, upAxis, camera, parts, showGrid, wireframe, autoRotate } = settings
  // Read when a load finishes: the active parts do not change while a runtime screen shows.
  const mergeKeys = useRef(mergeStatic)
  useEffect(() => {
    mergeKeys.current = mergeStatic
  }, [mergeStatic])
  const current = result?.scene === scene && result?.url === url ? result : null
  const loadedUrl = current?.status === 'ready' ? url : undefined
  const loading = Boolean(scene && url && !current)
  const failed = current?.status === 'error'

  useEffect(() => {
    if (!scene) return
    if (!url) {
      scene.clearModel()
      partsChanged([])
      return
    }
    let active = true
    scene
      .load(url, modelFormat, modelName)
      .then((tree) => {
        if (!active) return
        if (mergeKeys.current) scene.mergeStatic(mergeKeys.current)
        setResult({ scene, url, status: 'ready' })
        partsChanged(tree)
      })
      .catch((error: unknown) => {
        if (!active) return
        setResult({ scene, url, status: 'error', message: error instanceof Error ? error.message : String(error) })
        partsChanged([])
      })
    return () => {
      active = false
    }
  }, [modelFormat, modelName, partsChanged, scene, url])

  // Without runtime merging (designer), static parts are drawn merged and stay pickable.
  const drawProxies = !mergeStatic
  useEffect(() => {
    scene?.setDrawProxies(drawProxies)
  }, [scene, drawProxies])

  // Options re-apply after each load (the new model starts without them).
  const rotationKey = JSON.stringify(settings.modelRotation)
  const groundKey = JSON.stringify(settings.gridOffset)
  useEffect(() => {
    scene?.setOrientation(upAxis, JSON.parse(rotationKey) as Model3DSettings['modelRotation'])
  }, [scene, upAxis, rotationKey, loadedUrl])
  useEffect(() => {
    scene?.setGroundOffset(JSON.parse(groundKey) as Model3DSettings['gridOffset'])
  }, [scene, groundKey, loadedUrl])
  // Compared by value: the settings object is rebuilt on every render (tag updates
  // included), and re-applying the saved camera would undo the operator's orbit.
  const cameraKey = camera ? JSON.stringify(camera) : ''
  const partsKey = JSON.stringify(parts)
  const partNamesKey = JSON.stringify(settings.partNames)
  const partValuesKey = JSON.stringify(partValues ?? {})
  const labelsKey = JSON.stringify(settings.labels)
  const labelValuesKey = JSON.stringify(labelValues ?? {})
  useEffect(() => {
    scene?.setCamera(cameraKey ? (JSON.parse(cameraKey) as Model3DCamera) : undefined)
  }, [scene, cameraKey, upAxis, rotationKey, loadedUrl])
  useEffect(() => {
    scene?.setParts(JSON.parse(partsKey) as Model3DSettings['parts'])
  }, [scene, partsKey, loadedUrl])
  useEffect(() => {
    scene?.setPartNames(JSON.parse(partNamesKey) as Record<string, string>)
  }, [scene, partNamesKey, loadedUrl])
  useEffect(() => {
    scene?.setPartValues(JSON.parse(partValuesKey) as Record<string, Model3DPartValues>)
  }, [scene, partValuesKey, loadedUrl])
  useEffect(() => {
    scene?.setLabels(JSON.parse(labelsKey) as Model3DSettings['labels'])
  }, [scene, labelsKey, loadedUrl])
  useEffect(() => {
    scene?.setLabelValues(JSON.parse(labelValuesKey) as Record<string, Model3DLabelValues>)
  }, [scene, labelValuesKey])
  useEffect(() => {
    scene?.setWireframe(wireframe)
  }, [scene, wireframe, loadedUrl])
  useEffect(() => {
    scene?.setGridVisible(showGrid)
  }, [scene, showGrid])
  useEffect(() => {
    scene?.setAutoRotate(autoRotate)
  }, [scene, autoRotate])
  const highlightKey = (highlightParts ?? []).join('|')
  useEffect(() => {
    scene?.setHighlight(highlightKey ? highlightKey.split('|') : [], hoverPart)
  }, [scene, highlightKey, hoverPart, loadedUrl])
  useEffect(() => {
    scene?.setNavigation(navigation)
  }, [scene, navigation])
  useEffect(() => {
    scene?.setJoint(jointPart)
  }, [scene, jointPart, loadedUrl])
  useEffect(() => {
    scene?.setFitCylinder(fitCylinder)
  }, [scene, fitCylinder])
  useEffect(() => {
    scene?.setHoverEnabled(hoverEnabled)
  }, [scene, hoverEnabled])
  const objectsKey = JSON.stringify(settings.objects)
  const objectValuesKey = JSON.stringify(objectValues ?? {})
  useEffect(() => {
    scene?.setObjects(JSON.parse(objectsKey) as Model3DSettings['objects'])
  }, [scene, objectsKey])
  useEffect(() => {
    scene?.setObjectValues(JSON.parse(objectValuesKey) as Record<string, Model3DObjectValues>)
  }, [scene, objectValuesKey])
  const gizmoId = gizmo?.id ?? null
  const gizmoMode = gizmo?.mode ?? 'translate'
  useEffect(() => {
    scene?.objectEditing?.setGizmo(gizmoId, gizmoMode)
  }, [scene, gizmoId, gizmoMode])
  useEffect(() => {
    scene?.objectEditing?.setDragEnabled(objectDrag)
  }, [scene, objectDrag])
  // Declared after orientation/camera/parts/objects effects so queued FOCUS_3D runs once ready.
  const isModelReady = Boolean(scene && (!url || loadedUrl === url))
  // Reported again for every new scene: its handle registers afresh, without readiness.
  useEffect(() => {
    modelReady(isModelReady)
  }, [isModelReady, modelReady, scene])

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="absolute inset-0" style={{ touchAction: interactive ? 'none' : undefined }} />
      {webglError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-xs text-muted-foreground">
          <AlertTriangle size={18} aria-hidden="true" />
          {t('widgets.model3d.webglUnsupported')}
        </div>
      ) : loading ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {t('widgets.model3d.loading')}
        </div>
      ) : failed ? (
        <div
          role="alert"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-xs text-destructive"
        >
          <AlertTriangle size={18} aria-hidden="true" />
          {t('widgets.model3d.loadFailed')}
        </div>
      ) : null}
    </div>
  )
}
