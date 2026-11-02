import { Maximize, RotateCcw } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { Model3DViewportHandle } from '@/features/widgets/components/model-3d/Model3DViewport'
import { selectionOf, useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type {
  DesignerWidget,
  Model3DPart,
  Model3DSettings,
  Model3DView,
  WidgetAction,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { objectSelectionKey, selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import { boundPartKeys, model3DSettings, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { InspectorHint } from './InspectorControls'
import { Model3DJointControls } from './Model3DJointControls'
import { Model3DJointDetect } from './Model3DJointDetect'
import { useModel3DObjects } from '../../hooks/useModel3DObjects'
import { Model3DObjectEditor } from './Model3DObjectEditor'
import { Model3DObjectsPanel } from './Model3DObjectsPanel'
import { Model3DPartBindings } from './Model3DPartBindings'
import { Model3DPartInteraction } from './Model3DPartInteraction'
import { Model3DPartLabels } from './Model3DPartLabels'
import { Model3DPartLook } from './Model3DPartLook'
import { Model3DPartMock } from './Model3DPartMock'
import { PartList } from './Model3DPartTree'

const VIEWS: readonly Model3DView[] = ['iso', 'front', 'back', 'left', 'right', 'top']
const NO_PARTS: Model3DPart[] = []

function findPart(parts: readonly Model3DPart[], key: string): Model3DPart | undefined {
  for (const part of parts) {
    if (part.key === key) return part
    const found = findPart(part.children, key)
    if (found) return found
  }
  return undefined
}

interface Model3DPartsPanelProps {
  widget: DesignerWidget
  /** Widgets of the screen (popup targets of part actions). */
  widgets: DesignerWidget[]
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
  onActionsChange: (actions: WidgetAction[]) => void
  onOpenCode?: (assetId?: string) => void
}

/**
 * Data tab of a MODEL_3D widget: the camera, the part tree and the selected
 * part's joint, colour and tags. The part is selected here or by clicking it
 * on the canvas once the widget is double-clicked (shared through
 * `useModel3DEditorStore`).
 */
export function Model3DPartsPanel({
  widget,
  widgets,
  projectId,
  onConfigChange,
  onBindingsChange,
  onActionsChange,
  onOpenCode,
}: Model3DPartsPanelProps) {
  const { t } = useTranslation()
  const settings = model3DSettings(widget.config)
  const widgetId = widget.id
  const tree = useModel3DEditorStore((state) => state.trees[widgetId] ?? NO_PARTS)
  const handle = useModel3DEditorStore((state) => state.handles[widgetId])
  const selection = useModel3DEditorStore((state) => selectionOf(state, widgetId))
  const pendingPivot = useModel3DEditorStore((state) => state.pendingPivot)
  const { select, setPicking, setTest, clearPendingPivot } = useModel3DEditorStore.getState()
  const boundKeys = useMemo(() => boundPartKeys(widget.bindings), [widget.bindings])
  const highlight = selection?.key ?? null
  const selectedPart = highlight ? findPart(tree, highlight) : undefined
  const hasOverrides = Object.keys(settings.parts).length > 0
  const sceneObjects = useModel3DObjects(widget, projectId, onConfigChange, onBindingsChange)
  const selectedObject = settings.objects.find((object) => object.id === selectedObjectId(highlight))
  const pendingObjectChange = useModel3DEditorStore((state) => state.pendingObjectChange)

  // An object moved with the gizmo on the canvas lands in this widget's config.
  useEffect(() => {
    if (!pendingObjectChange || pendingObjectChange.widgetId !== widgetId) return
    useModel3DEditorStore.getState().clearPendingObjectChange()
    sceneObjects.update(pendingObjectChange.id, pendingObjectChange.change)
  }, [pendingObjectChange, sceneObjects, widgetId])

  const objectsSection = (
    <>
      <Model3DObjectsPanel
        widgetId={widgetId}
        objects={settings.objects}
        selectedKey={highlight}
        full={sceneObjects.full}
        onAdd={(kind) => sceneObjects.add(kind)}
        onAddModel={(file) => void sceneObjects.addModel(file)}
      />
      {selectedObject && (
        <div className="overflow-hidden rounded-lg border border-border [&>div:first-child]:border-t-0">
          <Model3DObjectEditor
            key={selectedObject.id}
            widget={widget}
            object={selectedObject}
            projectId={projectId}
            onUpdate={(patch) => sceneObjects.update(selectedObject.id, patch)}
            onRemove={() => sceneObjects.remove(selectedObject.id)}
            onBindingsChange={onBindingsChange}
          />
          <Model3DPartLabels
            widget={widget}
            part={{
              key: objectSelectionKey(selectedObject.id),
              name: selectedObject.name ?? selectedObject.id,
              isMesh: true,
              children: [],
            }}
            settings={settings}
            projectId={projectId}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
          />
        </div>
      )}
    </>
  )

  // A joint origin picked on the canvas lands in this widget's config.
  const partsKey = JSON.stringify(settings.parts)
  useEffect(() => {
    if (!pendingPivot || pendingPivot.widgetId !== widgetId) return
    clearPendingPivot()
    const parts = JSON.parse(partsKey) as Model3DSettings['parts']
    const patch = pendingPivot.axis
      ? { pivot: pendingPivot.point, axis: pendingPivot.axis }
      : { pivot: pendingPivot.point }
    onConfigChange({ parts: withPartStyle(parts, pendingPivot.key, patch) })
  }, [clearPendingPivot, onConfigChange, partsKey, pendingPivot, widgetId])

  // Preset views and fit are saved at once, like an orbit on the canvas.
  const moveCamera = (move: (viewport: Model3DViewportHandle) => void) => {
    if (!handle) return
    move(handle)
    onConfigChange({ camera: handle.getCamera() })
  }

  if (!settings.modelUrl)
    return (
      <div className="space-y-3">
        <InspectorHint>{t('designer.model3d.noModel')}</InspectorHint>
        {objectsSection}
      </div>
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {VIEWS.map((view) => (
          <Button
            key={view}
            type="button"
            size="xs"
            variant="outline"
            className="h-6 px-2"
            disabled={!handle}
            onClick={() => moveCamera((camera) => camera.setView(view))}
          >
            {t(`designer.model3d.viewer.views.${view}`)}
          </Button>
        ))}
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="h-6 px-2"
          disabled={!handle}
          onClick={() => moveCamera((camera) => camera.fit())}
        >
          <Maximize size={12} aria-hidden="true" />
          {t('designer.model3d.viewer.fit')}
        </Button>
      </div>
      <div className="rounded-lg border border-border">
        <div className="flex h-8 items-center justify-between gap-2 border-b border-border px-2">
          <span className="text-xs font-semibold text-foreground">{t('designer.model3d.viewer.parts')}</span>
          {hasOverrides && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="h-6"
              onClick={() => onConfigChange({ parts: undefined })}
            >
              <RotateCcw size={12} aria-hidden="true" />
              {t('designer.model3d.viewer.showAll')}
            </Button>
          )}
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {tree.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">{t('designer.model3d.viewer.partsEmpty')}</p>
          ) : (
            <PartList
              parts={tree}
              depth={0}
              settings={settings}
              boundKeys={boundKeys}
              highlight={highlight}
              onHighlight={(key) => select(widgetId, key)}
              onConfigChange={onConfigChange}
            />
          )}
        </div>
      </div>
      {objectsSection}
      {selectedObject ? null : selectedPart ? (
        <div className="overflow-hidden rounded-lg border border-border [&>div:first-child]:border-t-0">
          <Model3DPartLook part={selectedPart} settings={settings} onConfigChange={onConfigChange} />
          <Model3DPartMock part={selectedPart} settings={settings} onConfigChange={onConfigChange} />
          <Model3DJointControls
            key={`joint-${selectedPart.key}`}
            part={selectedPart}
            tree={tree}
            settings={settings}
            picking={selection?.picking ?? false}
            onPickingChange={(picking) => setPicking(widgetId, picking)}
            test={selection?.test ?? { angle: 0, move: 0 }}
            onTestChange={(test) => setTest(widgetId, test)}
            onConfigChange={onConfigChange}
          />
          <Model3DJointDetect
            projectId={projectId}
            part={selectedPart}
            tree={tree}
            settings={settings}
            onConfigChange={onConfigChange}
          />
          <Model3DPartInteraction
            widget={widget}
            widgets={widgets}
            part={selectedPart}
            settings={settings}
            projectId={projectId}
            onConfigChange={onConfigChange}
            onActionsChange={onActionsChange}
            onOpenCode={onOpenCode}
          />
          <Model3DPartLabels
            widget={widget}
            part={selectedPart}
            settings={settings}
            projectId={projectId}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
          />
          <Model3DPartBindings
            key={selectedPart.key}
            widget={widget}
            part={selectedPart}
            settings={settings}
            projectId={projectId}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
          />
        </div>
      ) : (
        tree.length > 0 && <InspectorHint>{t('designer.model3d.binding.selectPart')}</InspectorHint>
      )}
    </div>
  )
}
