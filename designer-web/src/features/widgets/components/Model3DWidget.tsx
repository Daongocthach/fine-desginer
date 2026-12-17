import { Box, Crosshair, Loader2, Rotate3D } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { resolveApiAssetUrl } from '@/services/api'
import { useModel3DPartInteraction } from '../hooks/useModel3DPartInteraction'
import { useModel3DRegistry } from '../hooks/useModel3DRegistry'
import { selectionOf, useModel3DEditorStore } from '../stores/model-3d-editor.store'
import type { Model3DCamera, Model3DPart, Model3DPick, WidgetComponentProps } from '../types'
import type { Model3DViewportHandle } from './model-3d/Model3DViewport'
import { labelBoundValues } from '../utils/model-3d-labels.utils'
import { objectBoundValues, objectSelectionKey, selectedObjectId, viewObjects } from '../utils/model-3d-objects.utils'
import { useProjectDesign } from '../hooks/useProjectDesign'
import { isolationValues } from '../utils/model-3d-editor.utils'
import { activePartKeys, model3DSettings, partBoundValues, pickedPartKey } from '../utils/model-3d.utils'

// three.js is large: only screens with a 3D widget download it.
const Model3DViewport = lazy(() =>
  import('./model-3d/Model3DViewport').then((module) => ({ default: module.Model3DViewport })),
)

/**
 * MODEL_3D: a 3D model on a grid. In the designer it shows the saved camera and
 * leaves the mouse to the canvas; parts, joints and objects are edited in the
 * full-screen 3D editor (`Model3DFullEditor`), while it is open the canvas only
 * shows a placeholder (one WebGL view per model). In preview/runtime the
 * operator can orbit, zoom and pan when allowed. Tags bound to
 * `part_<path>_<color|visible|angle|spin|move>` drive single parts.
 */
export function Model3DWidget(props: WidgetComponentProps) {
  const { t } = useTranslation()
  const widgetId = props.widget.id
  const inEditor = useModel3DEditorStore((state) => !props.runtime && state.interactiveWidgetId === widgetId)
  if (inEditor)
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-muted/40 p-3 text-center text-xs text-muted-foreground">
        <Rotate3D size={22} aria-hidden="true" />
        <span>{t('designer.model3d.editor.openOnCanvas')}</span>
      </div>
    )
  return <Model3DScene {...props} />
}

interface Model3DSceneProps extends WidgetComponentProps {
  /** Full-screen 3D editor: the mouse orbits the model, a click selects a part, the gizmo moves objects. */
  editing?: boolean
}

/** The model of a MODEL_3D widget, on the canvas, in the 3D editor or at runtime. */
export function Model3DScene({ widget, runtime, values, onPartClick, editing: editorOpen = false }: Model3DSceneProps) {
  const { t } = useTranslation()
  const settings = model3DSettings(widget.config)
  const { runtimeSimulation } = useProjectDesign()
  const runtimeRegistry = useModel3DRegistry()
  const url = settings.modelUrl ? resolveApiAssetUrl(settings.modelUrl) : undefined
  const widgetId = widget.id
  const selection = useModel3DEditorStore((state) => (runtime ? null : selectionOf(state, widgetId)))
  const editing = !runtime && editorOpen
  const bound = partBoundValues(values)
  const interaction = useModel3DPartInteraction({
    runtime,
    actions: widget.actions,
    parts: settings.parts,
    onPartClick,
  })
  const selectedKey = selection?.key ?? null
  const gizmoMode = useModel3DEditorStore((state) => state.gizmoMode)
  const navigation = useModel3DEditorStore((state) => state.navigation)
  const hoverKey = useModel3DEditorStore((state) =>
    editorOpen && state.hover?.widgetId === widgetId ? state.hover.key : null,
  )
  const isolatedKey = useModel3DEditorStore((state) =>
    editorOpen && state.isolated?.widgetId === widgetId ? state.isolated.key : null,
  )
  const tree = useModel3DEditorStore((state) => (isolatedKey ? state.trees[widgetId] : undefined))
  // Ctrl/Cmd/Shift on the press adds the clicked part to the selection.
  const addToSelection = useRef(false)
  // Runtime: parts addressed one by one; the viewport merges the meshes of the others once loaded.
  const activeKeys = runtime ? activePartKeys(settings, widget.bindings, widget.actions) : undefined
  // Added objects load their own files (other uploaded models); on a runtime
  // without simulation, conveyors run only with a bound speed tag.
  const restConveyors = Boolean(runtime) && !runtimeSimulation
  const objects = viewObjects(settings.objects, resolveApiAssetUrl, restConveyors)
  const test = selection?.test
  // The viewport compares part values by content, so a new object per render is fine.
  const tested = selectedKey && test && (test.angle || test.move) ? { ...bound, [selectedKey]: test } : bound
  const partValues = isolatedKey && tree ? isolationValues(tree, isolatedKey, tested) : tested

  const onPartsChange = useCallback(
    (tree: Model3DPart[]) => {
      if (!runtime) useModel3DEditorStore.getState().setTree(widgetId, tree)
    },
    [runtime, widgetId],
  )
  // The view the designer leaves after orbiting is the widget's saved camera.
  const onCameraChange = useCallback(
    (camera: Model3DCamera) => useModel3DEditorStore.getState().changeCamera(widgetId, camera),
    [widgetId],
  )
  const onReady = useCallback(
    (handle: Model3DViewportHandle | null) => {
      if (runtime) runtimeRegistry?.register(widgetId, handle)
      else useModel3DEditorStore.getState().setHandle(widgetId, handle)
    },
    [runtime, runtimeRegistry, widgetId],
  )
  const onModelReady = useCallback(
    (ready: boolean) => {
      if (runtime) runtimeRegistry?.setReady(widgetId, ready)
    },
    [runtime, runtimeRegistry, widgetId],
  )
  const onPick = useCallback(
    (pick: Model3DPick | null) => {
      const store = useModel3DEditorStore.getState()
      const current = selectionOf(store, widgetId)
      if (current?.picking === 'cylinder') {
        if (pick?.cylinder) store.pickPivot(widgetId, pick.cylinder.pivot, pick.cylinder.axis)
        else if (pick) toast.error(t('designer.model3d.joint.notRound'))
        return
      }
      if (current?.picking) {
        if (pick) store.pickPivot(widgetId, pick.point)
        return
      }
      if (addToSelection.current && pick) store.toggleSelect(widgetId, pickedPartKey(pick.key, null))
      else store.select(widgetId, pick ? pickedPartKey(pick.key, current?.key ?? null) : null)
    },
    [t, widgetId],
  )
  // A floor drag selects the grabbed object, unless it is already part of the selection (which moves along).
  const onObjectGrab = useCallback(
    (id: string) => {
      const store = useModel3DEditorStore.getState()
      const key = objectSelectionKey(id)
      if (!selectionOf(store, widgetId)?.keys.includes(key)) store.select(widgetId, key)
    },
    [widgetId],
  )
  // The runtime handle leaves the registry when the viewport disposes its scene (`onReady(null)`):
  // dropping it here too would also drop it when only these deps change, while the scene stays.
  useEffect(
    () => () => {
      if (!runtime) useModel3DEditorStore.getState().setHandle(widgetId, null)
    },
    [runtime, widgetId],
  )

  // While orbiting on the canvas, presses must not drag the widget or start a marquee.
  const stop = editing ? (event: SyntheticEvent) => event.stopPropagation() : undefined
  const { containerRef } = interaction
  const wheelRef = useCallback(
    (element: HTMLDivElement | null) => {
      containerRef.current = element
      if (!element || !editing) return
      const stopWheel = (event: WheelEvent) => event.stopPropagation()
      element.addEventListener('wheel', stopWheel, { passive: true })
      return () => element.removeEventListener('wheel', stopWheel)
    },
    [containerRef, editing],
  )

  return (
    <div
      ref={wheelRef}
      className="relative h-full w-full overflow-hidden"
      style={{
        cursor: selection?.picking
          ? 'crosshair'
          : editing
            ? navigation === 'pan'
              ? 'move'
              : 'grab'
            : interaction.hover?.clickable
              ? 'pointer'
              : undefined,
      }}
      onPointerDown={stop}
      onPointerDownCapture={(event) => {
        addToSelection.current = event.shiftKey || event.ctrlKey || event.metaKey
      }}
      onDoubleClick={stop}
    >
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-label={t('widgets.model3d.loading')} />
          </div>
        }
      >
        <Model3DViewport
          url={url}
          settings={{ ...settings, objects, autoRotate: editing ? false : settings.autoRotate }}
          partValues={partValues}
          labelValues={labelBoundValues(values)}
          interactive={runtime ? settings.allowOrbit : editing}
          highlightParts={selection?.keys}
          hoverPart={hoverKey}
          navigation={editing ? navigation : 'orbit'}
          fitCylinder={selection?.picking === 'cylinder'}
          onPick={editing ? onPick : interaction.onPick}
          onHover={interaction.onHover}
          objectValues={objectBoundValues(values)}
          mergeStatic={activeKeys}
          gizmo={editing ? { id: selectedObjectId(selectedKey) ?? null, mode: gizmoMode } : undefined}
          onObjectChange={
            editing ? (changes) => useModel3DEditorStore.getState().changeObjects(widgetId, changes) : undefined
          }
          onObjectGrab={editing ? onObjectGrab : undefined}
          objectDrag={!selection?.picking}
          onCameraChange={editing ? onCameraChange : undefined}
          onPartsChange={onPartsChange}
          onReady={onReady}
          onModelReady={onModelReady}
          lowPower={Boolean(runtime) && !settings.runtimeHighQuality}
        />
      </Suspense>
      {interaction.hover?.text && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 max-w-[240px] rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
          style={{ left: interaction.hover.x + 12, top: interaction.hover.y + 12 }}
        >
          {interaction.hover.text}
        </div>
      )}
      {!url && !settings.objects.length && !runtime && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-muted-foreground">
          <Box size={22} aria-hidden="true" />
          <span className="font-medium text-foreground/80">{t('widgets.model3d.emptyTitle')}</span>
          <span>{t('widgets.model3d.emptyHint')}</span>
        </div>
      )}
      {editing && (url || settings.objects.length > 0) && (
        <div className="pointer-events-none absolute top-2 left-2 flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-md bg-background/85 px-2 py-1 text-3xs text-muted-foreground shadow-sm">
          {selection?.picking ? (
            <Crosshair size={12} className="shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <Rotate3D size={12} className="shrink-0 text-primary" aria-hidden="true" />
          )}
          <span className="truncate">
            {t(
              selection?.picking === 'cylinder'
                ? 'designer.model3d.joint.pickingAxis'
                : selection?.picking
                  ? 'designer.model3d.joint.picking'
                  : 'designer.model3d.canvas.editing',
            )}
          </span>
        </div>
      )}
    </div>
  )
}
