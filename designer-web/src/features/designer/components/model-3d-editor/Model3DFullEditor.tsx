import { ArrowLeft, Check, Maximize } from 'lucide-react'
import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Model3DScene } from '@/features/widgets/components/Model3DWidget'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import { resolveWidgetBindingValues } from '@/features/widgets/utils/binding-values.utils'
import type { DesignerWidget, Model3DView, WidgetAction, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { useModel3DEditing } from '../../hooks/useModel3DEditing'
import { useSimulatorStatus, useSimulatorTagValues } from '../../hooks/useSimulatorValues'
import { selectWidgets } from '../../stores/designer.selectors'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { SimulatorToggle } from '../DesignerHeaderActions'
import { HeaderHistoryButtons } from '../header/HeaderHistoryButtons'
import { Model3DEditorOutline } from './Model3DEditorOutline'
import { Model3DEditorProperties } from './Model3DEditorProperties'

const VIEWS: readonly Model3DView[] = ['iso', 'front', 'back', 'left', 'right', 'top']

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

interface Model3DFullEditorProps {
  widgetId: string
  projectId?: string
  onClose: () => void
  onOpenCode?: (assetId?: string) => void
  /** Designer simulator: while on, the model shows the live values of its tags (parts move, labels update). */
  simulatorEnabled?: boolean
  onToggleSimulator?: () => void
}

/**
 * Full-screen editor of one MODEL_3D widget, over the designer: part tree and
 * scene objects on the left, the model in the middle (orbit, click a part,
 * gizmo on objects, pick joint origins), the selected part or object on the
 * right. It edits the widget in the designer store, so undo, autosave and
 * collaboration work as on the canvas.
 */
export function Model3DFullEditor({
  widgetId,
  projectId,
  onClose,
  onOpenCode,
  simulatorEnabled = false,
  onToggleSimulator,
}: Model3DFullEditorProps) {
  const widgets = useDesignerStore(selectWidgets)
  const widget = widgets.find((item) => item.id === widgetId && item.type.toUpperCase() === 'MODEL_3D')

  // A widget deleted (or undone away) meanwhile closes the editor.
  useEffect(() => {
    if (!widget && widgets.length > 0) onClose()
  }, [onClose, widget, widgets.length])

  if (!widget) return null
  return (
    <Model3DEditorShell
      widget={widget}
      widgets={widgets}
      projectId={projectId}
      onClose={onClose}
      onOpenCode={onOpenCode}
      simulatorEnabled={simulatorEnabled}
      onToggleSimulator={onToggleSimulator}
    />
  )
}

function Model3DEditorShell({
  widget,
  widgets,
  projectId,
  onClose,
  onOpenCode,
  simulatorEnabled = false,
  onToggleSimulator,
}: Omit<Model3DFullEditorProps, 'widgetId'> & { widget: DesignerWidget; widgets: DesignerWidget[] }) {
  const { t } = useTranslation()
  const tagValues = useSimulatorTagValues()
  const simulatorStatus = useSimulatorStatus()
  // Bound part angles, colours and label values, as on the canvas while simulating.
  const values = useMemo(
    () => (simulatorEnabled ? resolveWidgetBindingValues(widget, tagValues) : undefined),
    [simulatorEnabled, tagValues, widget],
  )
  const actions = useDesignerActions()
  const widgetId = widget.id

  const onConfigChange = useCallback(
    (patch: WidgetConfig) =>
      actions.updateWidgetConfig(widgetId, patch, {
        historyGroup: `model3d:${widgetId}:${Object.keys(patch).join(',')}`,
      }),
    [actions, widgetId],
  )
  const onBindingsChange = useCallback(
    (bindings: WidgetBinding[]) => actions.updateWidget(widgetId, { bindings }),
    [actions, widgetId],
  )
  const onActionsChange = useCallback(
    (widgetActions: WidgetAction[]) => actions.updateWidget(widgetId, { actions: widgetActions }),
    [actions, widgetId],
  )
  const editing = useModel3DEditing(widget, projectId, onConfigChange, onBindingsChange)

  // While open, the canvas shows a placeholder for this widget and the mouse orbits the model here.
  useEffect(() => {
    useModel3DEditorStore.getState().setInteractive(widgetId)
    return () => useModel3DEditorStore.getState().setInteractive(null)
  }, [widgetId])

  // Escape: stop picking a joint origin, then drop the selection, then close the editor.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isEditableTarget(event.target)) return
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return
      const store = useModel3DEditorStore.getState()
      const selection = store.selection?.widgetId === widgetId ? store.selection : null
      if (selection?.picking) store.setPicking(widgetId, false)
      else if (selection?.key) store.select(widgetId, null)
      else onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, widgetId])

  const { handle, moveCamera, settings } = editing
  const openCode = onOpenCode
    ? (assetId?: string) => {
        onClose()
        onOpenCode(assetId)
      }
    : undefined

  return (
    <div
      role="region"
      aria-label={t('designer.model3d.editor.title')}
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-2">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onClose}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span className="max-sm:hidden">{t('designer.model3d.editor.back')}</span>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {widget.name || settings.modelName || t('designer.model3d.editor.title')}
          </p>
        </div>
        {settings.modelUrl && (
          <div className="flex items-center gap-1 max-lg:hidden">
            {VIEWS.map((view) => (
              <Button
                key={view}
                type="button"
                size="xs"
                variant="ghost"
                disabled={!handle}
                onClick={() => moveCamera((camera) => camera.setView(view))}
              >
                {t(`designer.model3d.viewer.views.${view}`)}
              </Button>
            ))}
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={!handle}
              onClick={() => moveCamera((camera) => camera.fit())}
            >
              <Maximize size={12} aria-hidden="true" />
              {t('designer.model3d.viewer.fit')}
            </Button>
          </div>
        )}
        <HeaderHistoryButtons />
        {onToggleSimulator && (
          <SimulatorToggle enabled={simulatorEnabled} status={simulatorStatus} onToggle={onToggleSimulator} />
        )}
        <Button type="button" size="sm" className="gap-1.5" onClick={onClose}>
          <Check size={14} aria-hidden="true" />
          {t('designer.model3d.editor.done')}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <aside className="w-64 shrink-0 border-r border-border bg-card max-md:hidden">
          <Model3DEditorOutline widgetId={widgetId} editing={editing} onConfigChange={onConfigChange} />
        </aside>
        <main className="relative min-h-0 min-w-0 flex-1 bg-muted/30 max-md:min-h-[45%]">
          <Model3DScene widget={widget} projectId={projectId} values={values} editing />
        </main>
        <aside className="w-80 shrink-0 overflow-y-auto border-l border-border bg-card max-md:w-full max-md:flex-1 max-md:border-l-0 max-md:border-t">
          <Model3DEditorProperties
            widget={widget}
            widgets={widgets}
            projectId={projectId}
            editing={editing}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
            onActionsChange={onActionsChange}
            onOpenCode={openCode}
          />
        </aside>
      </div>
    </div>
  )
}
