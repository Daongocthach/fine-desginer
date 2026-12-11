import { ArrowLeft, Check, ScanEye, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Model3DScene } from '@/features/widgets/components/Model3DWidget'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import { resolveWidgetBindingValues } from '@/features/widgets/utils/binding-values.utils'
import { findPart, partDisplayName } from '@/features/widgets/utils/model-3d-editor.utils'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import { withPartName } from '@/features/widgets/utils/model-3d.utils'
import type {
  DesignerWidget,
  Model3DVector,
  WidgetAction,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { useModel3DEditing } from '../../hooks/useModel3DEditing'
import { useModel3DEditorShortcuts } from '../../hooks/useModel3DEditorShortcuts'
import { useModel3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { useSimulatorStatus, useSimulatorTagValues } from '../../hooks/useSimulatorValues'
import { selectWidgets } from '../../stores/designer.selectors'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { SimulatorToggle } from '../SimulatorToggle'
import { Model3DEditorInspector } from './Model3DEditorInspector'
import { Model3DEditorSidebar } from './Model3DEditorSidebar'
import { Model3DEditorToolbar } from './Model3DEditorToolbar'
import { Model3DPartMenu, type Model3DMenuTarget } from './Model3DPartMenu'
import {
  MODEL3D_COMPONENT_MIME,
  readLibraryItem,
  type Model3DLibraryItem,
} from '../../utils/model-3d-equipment.utils'
import { Model3DArrayDialog } from './Model3DArrayDialog'
import { Model3DRenameDialog } from './Model3DRenameDialog'

/** A right press that moves further than this (pixels) pans the view instead of opening the menu. */
const MENU_SLOP = 4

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
 * Full-screen editor of one MODEL_3D widget, over the designer and laid out
 * like it: the part and object lists on the left, the model with a floating
 * tool bar in the middle (orbit, click a part, gizmo on objects, pick joint
 * origins, right-click menu), the inspector of the selection on the right. It edits the widget in the designer store, so undo, autosave and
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
  const commands = useModel3DPartCommands(widgetId, editing, onConfigChange)
  const [menu, setMenu] = useState<Model3DMenuTarget | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [arraying, setArraying] = useState<string | null>(null)
  const rightPress = useRef<{ x: number; y: number } | null>(null)
  useModel3DEditorShortcuts(widgetId, editing, commands, onClose)

  // While open, the canvas shows a placeholder for this widget and the mouse orbits the model here.
  useEffect(() => {
    const store = useModel3DEditorStore.getState()
    store.setInteractive(widgetId)
    return () => {
      store.setInteractive(null)
      store.setIsolated(widgetId, null)
      store.setHover(widgetId, null)
    }
  }, [widgetId])

  const { settings, tree } = editing
  const isolatedKey = useModel3DEditorStore((state) =>
    state.isolated?.widgetId === widgetId ? state.isolated.key : null,
  )
  const isolatedPart = isolatedKey ? findPart(tree, isolatedKey) : undefined
  const renamedPart = renaming ? findPart(tree, renaming) : undefined
  const arrayedObject = arraying ? settings.objects.find((object) => object.id === arraying) : undefined

  /** Menu of a row or a picked part: on the whole selection when the key is in it. */
  const openMenu = (key: string, x: number, y: number) => {
    const store = useModel3DEditorStore.getState()
    const selected = store.selection?.widgetId === widgetId ? store.selection.keys : []
    // The key itself when selected, else the selected assembly it lies in (a click on the model hits a leaf).
    const owner = selected.includes(key) ? key : selected.find((item) => key.startsWith(`${item}/`))
    if (owner) {
      setMenu({ x, y, key: owner, keys: selected })
      return
    }
    store.select(widgetId, key)
    setMenu({ x, y, key, keys: [key] })
  }
  // A right click (no drag: that pans) on the model opens the menu of the part under it.
  const onPointerDownCapture = (event: PointerEvent) => {
    rightPress.current = event.button === 2 ? { x: event.clientX, y: event.clientY } : null
  }
  const onPointerUpCapture = (event: PointerEvent) => {
    const press = rightPress.current
    rightPress.current = null
    if (event.button !== 2 || !press || Math.hypot(event.clientX - press.x, event.clientY - press.y) > MENU_SLOP)
      return
    const pick = editing.handle?.pickAt(event.clientX, event.clientY)
    if (pick) openMenu(pick.key, event.clientX, event.clientY)
    else if (commands.canPasteObjects()) setMenu({ x: event.clientX, y: event.clientY, key: null, keys: [] })
  }

  /** A library tile clicked (beside the model) or dropped on the view (at the floor point under it). */
  const addComponent = (item: Model3DLibraryItem, at?: Model3DVector) => {
    if (item.type === 'object') editing.sceneObjects.add(item.kind, {}, at)
    else void editing.sceneObjects.addEquipment(item.kind, at)
  }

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
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-2">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onClose}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span className="max-sm:hidden">{t('designer.model3d.editor.back')}</span>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {widget.name || settings.modelName || t('designer.model3d.editor.title')}
          </p>
        </div>
        {onToggleSimulator && (
          <SimulatorToggle enabled={simulatorEnabled} status={simulatorStatus} onToggle={onToggleSimulator} />
        )}
        <Button type="button" size="sm" className="gap-1.5" onClick={onClose}>
          <Check size={14} aria-hidden="true" />
          {t('designer.model3d.editor.done')}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <aside className="w-72 shrink-0 border-r border-border bg-card max-md:hidden">
          <Model3DEditorSidebar
            widget={widget}
            projectId={projectId}
            onAddComponent={(item) => addComponent(item)}
            editing={editing}
            commands={commands}
            onConfigChange={onConfigChange}
            onMenu={openMenu}
          />
        </aside>
        <main
          className="relative min-h-0 min-w-0 flex-1 bg-muted/30 max-md:min-h-[45%]"
          onPointerDownCapture={onPointerDownCapture}
          onPointerUpCapture={onPointerUpCapture}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(MODEL3D_COMPONENT_MIME)) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(event) => {
            const item = readLibraryItem(event.dataTransfer.getData(MODEL3D_COMPONENT_MIME))
            if (!item) return
            event.preventDefault()
            addComponent(item, editing.handle?.floorPointAt(event.clientX, event.clientY) ?? undefined)
          }}
        >
          <Model3DScene widget={widget} projectId={projectId} values={values} editing />
          {isolatedKey && (
            <div className="absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-2 rounded-full border border-primary/30 bg-card py-1 pr-1 pl-3 text-xs shadow-md">
              <ScanEye size={14} className="shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">
                {t('designer.model3d.editor.isolating', {
                  name: isolatedPart ? partDisplayName(isolatedPart, settings.partNames) : isolatedKey,
                })}
              </span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="h-6 gap-1 rounded-full"
                onClick={commands.exitIsolate}
              >
                <X size={12} aria-hidden="true" />
                {t('designer.model3d.editor.exitIsolate')}
              </Button>
            </div>
          )}
          <Model3DEditorToolbar widgetId={widgetId} editing={editing} commands={commands} />
        </main>
        <aside className="w-80 shrink-0 border-l border-border max-md:w-full max-md:flex-1 max-md:border-l-0 max-md:border-t">
          <Model3DEditorInspector
            widget={widget}
            widgets={widgets}
            projectId={projectId}
            editing={editing}
            commands={commands}
            onConfigChange={onConfigChange}
            onBindingsChange={onBindingsChange}
            onActionsChange={onActionsChange}
            onOpenCode={openCode}
            onRename={setRenaming}
          />
        </aside>
      </div>
      {menu && (
        <Model3DPartMenu
          target={menu}
          commands={commands}
          onRename={setRenaming}
          onArray={setArraying}
          onClose={() => setMenu(null)}
        />
      )}
      <Model3DRenameDialog
        part={
          renamedPart
            ? {
                key: renamedPart.key,
                fileName: renamedPart.name,
                name: partDisplayName(renamedPart, settings.partNames),
              }
            : null
        }
        onSave={(key, name) => {
          const partNames = withPartName(settings.partNames, key, name)
          onConfigChange({ partNames: Object.keys(partNames).length ? partNames : undefined })
        }}
        onClose={() => setRenaming(null)}
      />
      <Model3DArrayDialog
        target={
          arrayedObject
            ? {
                id: arrayedObject.id,
                name: commands.nameOf(objectSelectionKey(arrayedObject.id)),
                spacing: commands.arraySpacing(arrayedObject.id),
              }
            : null
        }
        onApply={commands.array}
        onClose={() => setArraying(null)}
      />
    </div>
  )
}
