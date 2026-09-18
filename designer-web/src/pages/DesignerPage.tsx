import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from '@/components/ui/sonner'
import { screensApi, type SaveScreenDesignPayload } from '@/api/screens.api'
import { widgetsApi } from '@/api/widgets.api'
import DesignerCanvas from '@/features/designer/components/DesignerCanvas'
import DesignerHeader from '@/features/designer/components/DesignerHeader'
import DesignerSidebar, { type DesignerSidebarMode } from '@/features/designer/components/DesignerSidebar'
import PropertyPanel from '@/features/designer/components/PropertyPanel'
import WidgetPropertyPanel from '@/features/designer/components/WidgetPropertyPanel'
import { DesignerProvider, parseDesignerJson, useDesignerStore } from '@/features/designer/stores/designer.store'
import type { DesignerScreen, DesignerWidget } from '@/features/designer/designer.types'
import type { Screen } from '@/features/screens/screen.types'
import DesignerLayout from '@/layouts/DesignerLayout'

export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const [initial, setInitial] = useState<{ screen: DesignerScreen; widgets: DesignerWidget[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!screenId) return
    Promise.all([screensApi.get(screenId), widgetsApi.listByScreen(screenId)])
      .then(([screen, widgets]) => setInitial({ screen: toDesignerScreen(screen), widgets }))
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu thiết kế.'),
      )
  }, [screenId])

  if (error) return <main className="grid h-screen place-items-center bg-slate-950 text-rose-300">{error}</main>
  if (!initial)
    return <main className="grid h-screen place-items-center bg-slate-950 text-slate-400">Đang tải Designer…</main>

  return (
    <DesignerProvider initial={initial}>
      <DesignerWorkspace screenId={screenId!} />
    </DesignerProvider>
  )
}

function DesignerWorkspace({ screenId }: { screenId: string }) {
  const { state, actions, toJson } = useDesignerStore()
  const [showGrid, setShowGrid] = useState(true)
  const [gridColor, setGridColor] = useState('#334155')
  const [sidebarMode, setSidebarMode] = useState<DesignerSidebarMode>('components')
  const [activeTool, setActiveTool] = useState<'select' | 'pan'>('select')
  const screen = state.screen
  const selectedWidgetId = state.selectedIds[0] ?? null
  const selectedWidget = state.widgets.find((widget) => widget.id === selectedWidgetId) ?? null

  useEffect(() => {
    const handleToolShortcut = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      )
        return
      if (event.key.toLowerCase() === 'v') setActiveTool('select')
      if (event.key.toLowerCase() === 'h') setActiveTool('pan')
    }
    window.addEventListener('keydown', handleToolShortcut)
    return () => window.removeEventListener('keydown', handleToolShortcut)
  }, [])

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
    if (key === 'resolution') {
      const match = String(value).match(/(\d+)\s*x\s*(\d+)/i)
      if (match) actions.setScreen({ ...screen, width: Number(match[1]), height: Number(match[2]) })
    }
    if (key === 'gridSize') actions.setGrid(Number(value), undefined)
    if (key === 'snapToGrid') actions.setGrid(undefined, Boolean(value))
    if (key === 'showGrid') setShowGrid(Boolean(value))
    if (key === 'gridColor') setGridColor(String(value))
  }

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
        />
      }
    >
      <DesignerSidebar
        jsonValue={jsonValue}
        activeMode={sidebarMode}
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

      <DesignerCanvas showGrid={showGrid} gridColor={gridColor} activeTool={activeTool} />

      {selectedWidget ? (
        <WidgetPropertyPanel
          widget={selectedWidget}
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
          screenName={screen?.name}
          description={screen?.description ?? ''}
          resolution={screen ? `${screen.width} x ${screen.height}` : undefined}
          backgroundColor={screen?.background ?? '#0B1220'}
          showGrid={showGrid}
          gridSize={state.gridSize}
          gridColor={gridColor}
          snapToGrid={state.snapToGrid}
          onScreenChange={updateScreen}
        />
      )}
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
