import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { screensApi, type SaveScreenDesignPayload } from '@/api/screens.api'
import { widgetsApi } from '@/api/widgets.api'
import { tagValuesApi } from '@/api/tag-values.api'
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
import {
  createWidgetId,
  type DesignerScreen,
  type DesignerWidget,
  type WidgetCreateInput,
} from '@/features/designer/designer.types'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { Screen } from '@/features/screens/screen.types'
import DesignerLayout from '@/layouts/DesignerLayout'

export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const [initial, setInitial] = useState<{ screen: DesignerScreen; widgets: DesignerWidget[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!screenId) return
    Promise.all([screensApi.get(screenId), widgetsApi.listByScreen(screenId)])
      .then(([screen, widgets]) => {
        setError('')
        setInitial({ screen: toDesignerScreen(screen), widgets })
      })
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu thiết kế.'),
      )
  }, [screenId])

  if (error)
    return (
      <main className="grid h-screen place-items-center bg-slate-100 text-rose-600 dark:bg-slate-950 dark:text-rose-300">
        {error}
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
  const [simulatorStatus, setSimulatorStatus] = useState<'idle' | 'loading' | 'connected' | 'error'>('idle')
  const [tagValues, setTagValues] = useState<TagValueSnapshot>({})
  const [projectName, setProjectName] = useState('Project')
  const screen = state.screen
  const widgetClipboardRef = useRef<DesignerWidget[]>([])
  const pasteCountRef = useRef(0)
  const selectedWidgetId = state.selectedIds[0] ?? null
  const selectedWidget = state.widgets.find((widget) => widget.id === selectedWidgetId) ?? null

  useEffect(() => {
    const projectId = screen?.projectId
    if (!simulatorEnabled || !projectId) return

    let active = true
    const refresh = async () => {
      setSimulatorStatus((current) => (current === 'connected' ? current : 'loading'))
      try {
        const snapshot = await tagValuesApi.snapshot(projectId, 'simulator')
        if (!active) return
        setTagValues(snapshot.values ?? {})
        setSimulatorStatus('connected')
      } catch {
        if (!active) return
        setSimulatorStatus('error')
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [screen?.projectId, simulatorEnabled])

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
            transform: binding.transform ?? binding.config ?? {},
          })),
      })),
    }),
    [],
  )

  const persist = useCallback(
    async (nextScreen: DesignerScreen | null, widgets: DesignerWidget[]) => {
      actions.markSaving()
      try {
        const saved = await screensApi.saveDesign(screenId, savePayload(nextScreen, widgets))
        actions.load(toDesignerScreen(saved), saved.widgets)
        actions.markSaved()
        toast.success('Đã lưu thiết kế màn hình')
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : 'Không thể lưu thiết kế.'
        actions.markSaveError(message)
        toast.error(message)
        throw requestError
      }
    },
    [actions, savePayload, screenId],
  )

  const jsonValue = useMemo(() => toJson(), [toJson])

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
    if (simulatorEnabled) {
      setTagValues({})
      setSimulatorStatus('idle')
    }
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
                onWidgetClick={(item) => {
                  actions.addWidget({
                    screenId,
                    type: item.type === 'circle' ? 'ELLIPSE' : item.type,
                    name: item.label,
                    x: 40,
                    y: 40,
                    width: item.defaultSize?.width,
                    height: item.defaultSize?.height,
                    zIndex: state.widgets.length,
                    config: item.defaultConfig,
                  })
                }}
                onJsonSave={async ({ text }) => {
                  const document = parseDesignerJson(text)
                  await persist(document.screen ? { ...document.screen, id: screenId } : state.screen, document.widgets)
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
                  const result = await screensApi.uploadImage(screenId, file)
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
                backgroundColor={screen?.background ?? '#0B1220'}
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
