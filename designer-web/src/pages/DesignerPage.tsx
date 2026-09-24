import { useCallback, useMemo, useRef, useState } from 'react'
import { unstable_usePrompt, useBeforeUnload, useParams } from 'react-router-dom'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import DesignerCanvas from '@/features/designer/components/DesignerCanvas'
import DesignerHeader from '@/features/designer/components/DesignerHeader'
import DesignerSidebar, { type DesignerSidebarMode } from '@/features/designer/components/DesignerSidebar'
import DesignerProjectSidebar, { type ProjectSidebarTab } from '@/features/designer/components/DesignerProjectSidebar'
import PropertyPanel from '@/features/designer/components/PropertyPanel'
import DesignerRightSidebar from '@/features/designer/components/DesignerRightSidebar'
import WidgetPropertyPanel from '@/features/designer/components/WidgetPropertyPanel'
import { useDesignerStore, DesignerProvider, parseDesignerJson } from '@/features/designer/stores/designer.store'
import { useKeyboardShortcuts } from '@/features/designer/hooks/use-keyboard-shortcuts'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import {
  createWidgetId,
  type DesignerScreen,
  type DesignerWidget,
  type WidgetCreateInput,
} from '@/features/designer/designer.types'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { Screen } from '@/features/screens/screen.types'
import { useScreen, useScreenMutations, type SaveScreenDesignPayload } from '@/features/screens/use-screens'
import { useScreenWidgets } from '@/features/widgets/use-widgets'
import DesignerLayout from '@/layouts/DesignerLayout'

export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const screenQuery = useScreen(screenId)
  const widgetsQuery = useScreenWidgets(screenId)
  const requestError = screenQuery.error ?? widgetsQuery.error
  const initial =
    screenQuery.data && widgetsQuery.data
      ? { screen: toDesignerScreen(screenQuery.data), widgets: widgetsQuery.data }
      : null

  if (requestError)
    return (
      <main className="grid h-screen place-items-center bg-slate-100 text-rose-600 dark:bg-slate-950 dark:text-rose-300">
        {requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu thiết kế.'}
      </main>
    )
  if (!initial || initial.screen.id !== screenId)
    return (
      <main className="grid h-screen place-items-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-400">
        Đang tải Designer…
      </main>
    )

  return (
    <DesignerProvider key={screenId} initial={initial}>
      <DesignerWorkspace screenId={screenId!} />
    </DesignerProvider>
  )
}

function DesignerWorkspace({ screenId }: { screenId: string }) {
  const { state, actions, toJson } = useDesignerStore()
  const [showGrid, setShowGrid] = useState(true)
  const [gridColor, setGridColor] = useState('#334155')
  const [sidebarMode, setSidebarMode] = useState<ProjectSidebarTab>('components')
  const [activeTool, setActiveTool] = useState<'select' | 'pan'>('select')
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true)
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)
  const [simulatorEnabled, setSimulatorEnabled] = useState(true)
  const [projectName, setProjectName] = useState('Project')
  const screen = state.screen
  const widgetClipboardRef = useRef<DesignerWidget[]>([])
  const pasteCountRef = useRef(0)
  const selectedWidgetId = state.selectedIds[0] ?? null
  const selectedWidget = state.widgets.find((widget) => widget.id === selectedWidgetId) ?? null
  const tagValuesQuery = useTagValues(screen?.projectId, 'simulator', simulatorEnabled)
  const tagValues: TagValueSnapshot = simulatorEnabled ? (tagValuesQuery.data?.values ?? {}) : {}
  const simulatorStatus = !simulatorEnabled
    ? 'idle'
    : tagValuesQuery.isError
      ? 'error'
      : tagValuesQuery.isFetching && !tagValuesQuery.data
        ? 'loading'
        : 'connected'
  const { saveDesign, uploadImage } = useScreenMutations()

  const savePayload = useCallback(
    (nextScreen: DesignerScreen | null, widgets: DesignerWidget[]): SaveScreenDesignPayload => ({
      screen: nextScreen
        ? {
            name: nextScreen.name,
            description: nextScreen.description ?? undefined,
            type: nextScreen.type,
            width: nextScreen.width,
            height: nextScreen.height,
            isStartup: nextScreen.isStartup,
            background: nextScreen.background ?? undefined,
            config: nextScreen.config,
          }
        : undefined,
      widgets: widgets.map((widget) => ({
        id: widget.id,
        name: widget.name || widget.type,
        type: widget.type.toUpperCase(),
        parentWidgetId: widget.parentWidgetId,
        position: {
          x: widget.x,
          y: widget.y,
          width: widget.width,
          height: widget.height,
          rotation: widget.rotation,
          zIndex: widget.zIndex,
        },
        visible: widget.visible,
        locked: widget.locked,
        config: widget.config,
        bindings: (widget.bindings ?? [])
          .filter((binding) => Boolean(binding.tagId && binding.property))
          .map((binding) => ({
            id: binding.id,
            tagId: binding.tagId as string,
            property: binding.property as string,
            bindingType: binding.bindingType ?? 'READ',
            config: binding.config ?? binding.transform ?? {},
            expression:
              binding.expression ??
              (typeof binding.config?.expression === 'string' ? binding.config.expression : undefined),
          })),
        actions: (widget.actions ?? [])
          .filter((action) => Boolean(action.event && (action.action || action.type)))
          .map((action) => ({
            id: action.id,
            event: action.event as string,
            action: (action.action ?? action.type) as string,
            target: action.target ?? undefined,
            config: action.config ?? {},
          })),
      })),
    }),
    [],
  )

  const persist = useCallback(
    async (nextScreen: DesignerScreen | null, widgets: DesignerWidget[], revision = state.documentRevision) => {
      const savedRevision = revision
      actions.markSaving(savedRevision)
      try {
        await saveDesign.mutateAsync({ id: screenId, payload: savePayload(nextScreen, widgets) })
        actions.markSaved(savedRevision)
        toast.success('Đã lưu thiết kế màn hình')
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : 'Không thể lưu thiết kế.'
        actions.markSaveError(savedRevision, message)
        toast.error(message)
        throw requestError
      }
    },
    [actions, saveDesign, savePayload, screenId, state.documentRevision],
  )

  const jsonValue = useMemo(() => toJson(), [toJson])
  const hasUnsavedChanges = state.saveState === 'dirty' || state.saveState === 'error' || state.saveState === 'saving'

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!hasUnsavedChanges) return
        event.preventDefault()
      },
      [hasUnsavedChanges],
    ),
  )
  unstable_usePrompt({
    when: hasUnsavedChanges,
    message: 'Thiết kế có thay đổi chưa lưu. Bạn có chắc muốn rời khỏi trang?',
  })

  function updateScreen(key: string, value: string | number | boolean) {
    if (!screen) return
    if (key === 'screenName') actions.setScreen({ ...screen, name: String(value) })
    if (key === 'description') actions.setScreen({ ...screen, description: String(value) })
    if (key === 'backgroundColor') actions.setScreen({ ...screen, background: String(value) })
    if (key === 'gridSize') actions.setGrid(Number(value), undefined)
    if (key === 'snapToGrid') actions.setGrid(undefined, Boolean(value))
    if (key === 'showGrid') setShowGrid(Boolean(value))
    if (key === 'gridColor') setGridColor(String(value))
  }

  const handleZoomIn = useCallback(() => {
    actions.setZoom(Math.min(4, Math.round((state.zoom + 0.25) * 100) / 100))
  }, [actions, state.zoom])

  const handleZoomOut = useCallback(() => {
    actions.setZoom(Math.max(0.1, Math.round((state.zoom - 0.25) * 100) / 100))
  }, [actions, state.zoom])

  const handleZoomReset = useCallback(() => {
    actions.setZoom(1.0)
  }, [actions])

  const handleDuplicate = useCallback(() => {
    if (!screen || state.selectedIds.length === 0) return
    const toDuplicate = state.widgets.filter((w) => state.selectedIds.includes(w.id))
    if (toDuplicate.length === 0) return

    const maxZ = Math.max(0, ...state.widgets.map((w) => w.zIndex))
    toDuplicate.forEach((widget, index) => {
      actions.addWidget({
        screenId: screen.id,
        type: widget.type,
        name: `${widget.name || widget.type} copy`,
        x: widget.x + state.gridSize,
        y: widget.y + state.gridSize,
        width: widget.width,
        height: widget.height,
        rotation: widget.rotation,
        zIndex: maxZ + index + 1,
        parentWidgetId: widget.parentWidgetId,
        config: { ...widget.config },
      })
    })
    toast.info(`Đã nhân bản ${toDuplicate.length} widget`)
  }, [actions, screen, state.gridSize, state.selectedIds, state.widgets])

  const handleCopy = useCallback(() => {
    const selected = state.widgets.filter((widget) => state.selectedIds.includes(widget.id))
    if (selected.length === 0) return
    widgetClipboardRef.current = selected.map((widget) => structuredClone(widget))
    pasteCountRef.current = 0
    toast.info(`Đã copy ${selected.length} component`)
  }, [state.selectedIds, state.widgets])

  const handlePaste = useCallback(() => {
    if (!screen || widgetClipboardRef.current.length === 0) return

    pasteCountRef.current += 1
    const offset = state.gridSize * pasteCountRef.current
    const maxZ = Math.max(0, ...state.widgets.map((widget) => widget.zIndex))
    const idMap = new Map(widgetClipboardRef.current.map((widget) => [widget.id, createWidgetId()]))
    const pasted: WidgetCreateInput[] = widgetClipboardRef.current.map((widget, index) => ({
      id: idMap.get(widget.id),
      screenId: screen.id,
      type: widget.type,
      name: `${widget.name || widget.type} copy`,
      parentWidgetId: widget.parentWidgetId ? (idMap.get(widget.parentWidgetId) ?? null) : null,
      x: Math.max(0, widget.x + offset),
      y: Math.max(0, widget.y + offset),
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation,
      zIndex: maxZ + index + 1,
      visible: widget.visible,
      locked: widget.locked,
      config: structuredClone(widget.config),
      bindings: (widget.bindings ?? []).map((binding) => ({
        ...structuredClone(binding),
        id: undefined,
        widgetId: undefined,
      })),
      actions: (widget.actions ?? []).map((action) => ({
        ...structuredClone(action),
        id: undefined,
        widgetId: undefined,
      })),
    }))

    actions.addWidgets(pasted)
    toast.info(`Đã paste ${pasted.length} component`)
  }, [actions, screen, state.gridSize, state.widgets])

  const handleSelectAll = useCallback(() => {
    if (state.widgets.length > 0) {
      actions.select(state.widgets.map((w) => w.id))
    }
  }, [actions, state.widgets])

  const handleClearSelection = useCallback(() => {
    actions.clearSelection()
  }, [actions])

  const handleToggleSimulator = useCallback(() => {
    setSimulatorEnabled(!simulatorEnabled)
  }, [simulatorEnabled])

  const handleProjectLoaded = useCallback((project: { name: string }) => {
    setProjectName(project.name)
  }, [])

  const handleNudge = useCallback(
    (dx: number, dy: number) => {
      if (state.selectedIds.length === 0) return
      for (const id of state.selectedIds) {
        const widget = state.widgets.find((w) => w.id === id)
        if (!widget || widget.locked) continue
        actions.updateWidget(id, {
          x: Math.max(0, widget.x + dx),
          y: Math.max(0, widget.y + dy),
        })
      }
    },
    [actions, state.selectedIds, state.widgets],
  )

  useKeyboardShortcuts({
    onUndo: actions.undo,
    onRedo: actions.redo,
    onSave: () => void persist(state.screen, state.widgets),
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onZoomReset: handleZoomReset,
    onToolSelect: () => setActiveTool('select'),
    onToolPan: () => setActiveTool('pan'),
    onDuplicate: handleDuplicate,
    onCopy: handleCopy,
    onPaste: handlePaste,
    onSelectAll: handleSelectAll,
    onClearSelection: handleClearSelection,
    onNudge: handleNudge,
    onToggleLeftSidebar: () => setLeftSidebarOpen((prev) => !prev),
    onToggleRightSidebar: () => setRightSidebarOpen((prev) => !prev),
  })

  return (
    <DesignerLayout
      header={
        <DesignerHeader
          screenName={screen?.name}
          screenId={screenId}
          zoom={Math.round(state.zoom * 100)}
          onZoomChange={(value) => actions.setZoom(value / 100)}
          saveState={state.saveState}
          onSave={() => void persist(state.screen, state.widgets)}
          onUndo={actions.undo}
          onRedo={actions.redo}
          canUndo={state.past.length > 0}
          canRedo={state.future.length > 0}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          leftSidebarOpen={leftSidebarOpen}
          rightSidebarOpen={rightSidebarOpen}
          onToggleLeftSidebar={() => setLeftSidebarOpen((prev) => !prev)}
          onToggleRightSidebar={() => setRightSidebarOpen((prev) => !prev)}
          simulatorEnabled={simulatorEnabled}
          simulatorStatus={simulatorStatus}
          onToggleSimulator={handleToggleSimulator}
        />
      }
    >
      <div className={cn('h-full shrink-0', !leftSidebarOpen && 'hidden')}>
        {screen?.projectId && (
          <DesignerProjectSidebar
            projectId={screen.projectId}
            screenId={screenId}
            tab={sidebarMode}
            onTabChange={setSidebarMode}
            onClose={() => setLeftSidebarOpen(false)}
            tagValues={tagValues}
            onProjectLoaded={handleProjectLoaded}
            designerPanel={
              <DesignerSidebar
                className="w-full border-r-0"
                hideModeTabs
                jsonValue={jsonValue}
                activeMode={sidebarMode as DesignerSidebarMode}
                onModeChange={setSidebarMode}
                selectedWidgetId={selectedWidgetId}
                documentDirty={state.saveState === 'dirty' || state.saveState === 'error'}
                savingJson={state.saveState === 'saving'}
                onJsonSave={async ({ text }) => {
                  const document = parseDesignerJson(text)
                  const nextScreen = document.screen ? { ...document.screen, id: screenId } : state.screen
                  const nextRevision = state.documentRevision + 1
                  actions.replaceDocument(nextScreen, document.widgets)
                  await persist(nextScreen, document.widgets, nextRevision)
                }}
              />
            }
          />
        )}
      </div>

      {!leftSidebarOpen && (
        <button
          type="button"
          onClick={() => setLeftSidebarOpen(true)}
          title="Mở thanh bên trái"
          aria-label="Mở thanh bên trái"
          className="absolute left-0 top-3 z-30 flex h-9 w-7 items-center justify-center rounded-r-md border border-l-0 border-slate-300 bg-white/95 text-slate-600 shadow-md backdrop-blur transition-all hover:w-8 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#080e1a]/95 dark:text-slate-400 dark:hover:bg-[#112344] dark:hover:text-white"
        >
          <PanelLeftOpen size={16} />
        </button>
      )}

      <DesignerCanvas showGrid={showGrid} gridColor={gridColor} activeTool={activeTool} tagValues={tagValues} />

      {!rightSidebarOpen && (
        <button
          type="button"
          onClick={() => setRightSidebarOpen(true)}
          title="Mở thanh thuộc tính"
          aria-label="Mở thanh thuộc tính"
          className="absolute right-0 top-3 z-30 flex h-9 w-7 items-center justify-center rounded-l-md border border-r-0 border-slate-300 bg-white/95 text-slate-600 shadow-md backdrop-blur transition-all hover:w-8 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#080e1a]/95 dark:text-slate-400 dark:hover:bg-[#112344] dark:hover:text-white"
        >
          <PanelRightOpen size={16} />
        </button>
      )}

      <div className={cn('h-full shrink-0 z-20', !rightSidebarOpen && 'hidden')}>
        <DesignerRightSidebar
          onClose={() => setRightSidebarOpen(false)}
          projectName={projectName}
          designPanel={
            selectedWidget ? (
              <WidgetPropertyPanel
                widget={selectedWidget}
                projectId={screen?.projectId}
                onChange={(patch) => actions.updateWidget(selectedWidget.id, patch)}
                onConfigChange={(patch) => actions.updateWidgetConfig(selectedWidget.id, patch)}
                onDelete={() => actions.removeWidgets([selectedWidget.id])}
                onImageUpload={async (file) => {
                  const result = await uploadImage.mutateAsync({ id: screenId, image: file })
                  actions.updateWidgetConfig(selectedWidget.id, { src: result.url })
                  toast.success('Đã tải ảnh lên. Bấm Save để lưu vào thiết kế.')
                  return result.url
                }}
              />
            ) : (
              <PropertyPanel
                embedded
                screenName={screen?.name}
                description={screen?.description ?? ''}
                backgroundColor={screen?.background || '#ffffff'}
                showGrid={showGrid}
                gridSize={state.gridSize}
                gridColor={gridColor}
                snapToGrid={state.snapToGrid}
                onScreenChange={updateScreen}
              />
            )
          }
        />
      </div>
    </DesignerLayout>
  )
}

function toDesignerScreen(screen: Screen): DesignerScreen {
  return {
    id: screen.id,
    projectId: screen.projectId,
    name: screen.name,
    description: screen.description,
    type: screen.type,
    isStartup: screen.isStartup,
    width: screen.width,
    height: screen.height,
    background: screen.background,
    config: screen.config as Record<string, unknown> | undefined,
  }
}
