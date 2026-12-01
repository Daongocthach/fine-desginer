import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { WidgetConfig } from '@/features/widgets/types'
import type { Model3DEditing } from '../../hooks/useModel3DEditing'
import { Model3DObjectsPanel } from '../inspector/Model3DObjectsPanel'
import { PartList } from '../inspector/Model3DPartTree'

interface Model3DEditorOutlineProps {
  widgetId: string
  editing: Model3DEditing
  onConfigChange: (patch: WidgetConfig) => void
}

/** Left column of the 3D editor: the model's part tree and the objects added to the scene. */
export function Model3DEditorOutline({ widgetId, editing, onConfigChange }: Model3DEditorOutlineProps) {
  const { t } = useTranslation()
  const { settings, tree, boundKeys, highlight, sceneObjects } = editing
  const hasOverrides = Object.keys(settings.parts).length > 0
  return (
    <div className="flex h-full min-h-0 flex-col">
      {settings.modelUrl && (
        <div className="flex min-h-0 flex-1 flex-col border-b border-border">
          <div className="flex h-9 shrink-0 items-center justify-between gap-2 px-3">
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
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
            {tree.length === 0 ? (
              <p className="px-2 py-3 text-xs text-muted-foreground">{t('designer.model3d.viewer.partsEmpty')}</p>
            ) : (
              <PartList
                parts={tree}
                depth={0}
                settings={settings}
                boundKeys={boundKeys}
                highlight={highlight}
                onHighlight={(key) => useModel3DEditorStore.getState().select(widgetId, key)}
                onConfigChange={onConfigChange}
              />
            )}
          </div>
        </div>
      )}
      <div className="max-h-[45%] shrink-0 overflow-y-auto p-3">
        <Model3DObjectsPanel
          widgetId={widgetId}
          objects={settings.objects}
          selectedKey={highlight}
          full={sceneObjects.full}
          onAdd={(kind) => sceneObjects.add(kind)}
          onAddModel={(file) => void sceneObjects.addModel(file)}
        />
      </div>
    </div>
  )
}
