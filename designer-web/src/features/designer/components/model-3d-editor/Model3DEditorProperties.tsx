import { MousePointerClick } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget, WidgetAction, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import type { Model3DEditing } from '../../hooks/useModel3DEditing'
import { Model3DJointControls } from '../inspector/Model3DJointControls'
import { Model3DJointDetect } from '../inspector/Model3DJointDetect'
import { Model3DObjectEditor } from '../inspector/Model3DObjectEditor'
import { Model3DPartBindings } from '../inspector/Model3DPartBindings'
import { Model3DPartInteraction } from '../inspector/Model3DPartInteraction'
import { Model3DPartLabels } from '../inspector/Model3DPartLabels'
import { Model3DPartLook } from '../inspector/Model3DPartLook'

interface Model3DEditorPropertiesProps {
  widget: DesignerWidget
  /** Widgets of the screen (popup targets of part actions). */
  widgets: DesignerWidget[]
  projectId?: string
  editing: Model3DEditing
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
  onActionsChange: (actions: WidgetAction[]) => void
  onOpenCode?: (assetId?: string) => void
}

/** Right column of the 3D editor: everything about the selected part or scene object. */
export function Model3DEditorProperties({
  widget,
  widgets,
  projectId,
  editing,
  onConfigChange,
  onBindingsChange,
  onActionsChange,
  onOpenCode,
}: Model3DEditorPropertiesProps) {
  const { t } = useTranslation()
  const { settings, tree, selection, selectedPart, selectedObject, sceneObjects } = editing
  const { setPicking, setTest } = useModel3DEditorStore.getState()

  if (selectedObject)
    return (
      <div className="[&>div:first-child]:border-t-0">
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
    )

  if (!selectedPart)
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-xs text-muted-foreground">
        <MousePointerClick size={22} aria-hidden="true" />
        <span>{t('designer.model3d.editor.selectHint')}</span>
      </div>
    )

  return (
    <div className="[&>div:first-child]:border-t-0">
      <div className="border-b border-border px-3 py-2">
        <p className="truncate text-sm font-semibold text-foreground">{selectedPart.name}</p>
        <p className="truncate font-mono text-3xs text-muted-foreground">{selectedPart.key}</p>
      </div>
      <Model3DPartLook part={selectedPart} settings={settings} onConfigChange={onConfigChange} />
      <Model3DJointControls
        key={`joint-${selectedPart.key}`}
        part={selectedPart}
        tree={tree}
        settings={settings}
        picking={selection?.picking ?? false}
        onPickingChange={(picking) => setPicking(widget.id, picking)}
        test={selection?.test ?? { angle: 0, move: 0 }}
        onTestChange={(test) => setTest(widget.id, test)}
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
  )
}
