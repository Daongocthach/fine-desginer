import { memo, useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import type { Project } from '@/features/projects/types'
import { useUploadScreenImage } from '@/features/screens/hooks'
import type { SavedScreenDesign } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { DesignerLayout } from '@/layouts/DesignerLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'
import { DEFAULT_GRID_COLOR } from '../constants'
import { useDesignerAutosave } from '../hooks/useDesignerAutosave'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerProject } from '../hooks/useDesignerProject'
import { useDesignerSimulator } from '../hooks/useDesignerSimulator'
import { useEditingLocale } from '../hooks/useEditingLocale'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { useProjectPresence } from '../hooks/useProjectPresence'
import {
  selectGridSize,
  selectPrimarySelectedId,
  selectScreen,
  selectSelectedWidget,
  selectSnapToGrid,
  selectWidgetCount,
  selectWidgets,
} from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { toDesignerScreen, toSavedDesignWidgets } from '../utils/design-payload.utils'
import { applyScreenProperty, isScreenPropertyKey } from '../utils/screen-properties.utils'
import { DesignerAgentPanel } from './DesignerAgentPanel'
import { DesignerCanvas } from './DesignerCanvas'
import { DesignerHeader } from './DesignerHeader'
import { DesignerProjectSidebar, type ProjectSidebarTab } from './DesignerProjectSidebar'
import { DesignerRightSidebar } from './DesignerRightSidebar'
import { DesignerSidebar, type PalettePointerDrop } from './DesignerSidebar'
import { DesignerSimulatorProvider } from './DesignerSimulatorProvider'
import { PropertyPanel } from './PropertyPanel'
import { WidgetPropertyPanel } from './WidgetPropertyPanel'

/** Tab on the screen edge that reopens a collapsed sidebar. */
const EDGE_TOGGLE_CLASS_NAME =
  'absolute top-3 z-30 h-9 w-7 rounded-none border border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground'

/** Enter and Escape close the current undo step of the inspector (see DesignerInspector). */
function endHistoryGroupOnKey(event: KeyboardEvent, end: () => void) {
  if (event.key === 'Enter' || event.key === 'Escape') end()
}

/** Undo-step key: consecutive edits of the same fields of one target form one step. */
function historyGroupOf(prefix: string, id: string, patch: object) {
  return `${prefix}:${id}:${Object.keys(patch).sort().join(',')}`
}

interface DesignerInspectorProps {
  screenId: string
  showGrid: boolean
  gridColor: string
  onShowGridChange: (show: boolean) => void
  onGridColorChange: (color: string) => void
  onOpenCode: (id?: string) => void
}

/**
 * The right-hand design panel: properties of the selected widget, or of the
 * screen. It subscribes to the selection itself, so selecting or editing does
 * not re-render the rest of the editor. Typing into one field is one undo step
 * that ends when focus leaves the field, on Enter/Escape, or when the
 * selection changes.
 */
const DesignerInspector = memo(function DesignerInspector({
  screenId,
  showGrid,
  gridColor,
  onShowGridChange,
  onGridColorChange,
  onOpenCode,
}: DesignerInspectorProps) {
  const actions = useDesignerActions()
  const screen = useDesignerStore(selectScreen)
  const selectedWidget = useDesignerStore(selectSelectedWidget)
  const gridSize = useDesignerStore(selectGridSize)
  const snapToGrid = useDesignerStore(selectSnapToGrid)

  const handleScreenChange = (key: string, value: string | number | boolean) => {
    if (!screen) return
    if (key === 'gridSize') actions.setGrid(Number(value), undefined)
    else if (key === 'snapToGrid') actions.setGrid(undefined, Boolean(value))
    else if (key === 'showGrid') onShowGridChange(Boolean(value))
    else if (key === 'gridColor') onGridColorChange(String(value))
    else if (isScreenPropertyKey(key)) {
      const next = applyScreenProperty(screen, key, value)
      if (next) actions.setScreen(next, { historyGroup: `screen:${key}` })
    }
  }

  return (
    <div
      className="contents"
      onBlurCapture={actions.endHistoryGroup}
      onKeyDownCapture={(event) => endHistoryGroupOnKey(event, actions.endHistoryGroup)}
    >
      {selectedWidget ? (
        <SelectedWidgetPanel
          widget={selectedWidget}
          screenId={screenId}
          projectId={screen?.projectId}
          onOpenCode={onOpenCode}
        />
      ) : (
        <PropertyPanel
          embedded
          screenName={screen?.name}
          description={screen?.description ?? ''}
          backgroundColor={screen?.background || '#ffffff'}
          screenWidth={screen?.width}
          screenHeight={screen?.height}
          showGrid={showGrid}
          gridSize={gridSize}
          gridColor={gridColor}
          snapToGrid={snapToGrid}
          onScreenChange={handleScreenChange}
        />
      )}
    </div>
  )
})

function SelectedWidgetPanel({
  widget,
  screenId,
  projectId,
  onOpenCode,
}: {
  widget: DesignerWidget
  screenId: string
  projectId?: string
  onOpenCode: (id?: string) => void
}) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  // Only the property panel needs the full list (parents, popups, bindings).
  const widgets = useDesignerStore(selectWidgets)
  const uploadImage = useUploadScreenImage()
  return (
    <WidgetPropertyPanel
      onOpenCode={onOpenCode}
      widget={widget}
      widgets={widgets}
      projectId={projectId}
      onChange={(patch) =>
        actions.updateWidget(widget.id, patch, { historyGroup: historyGroupOf('widget', widget.id, patch) })
      }
      onConfigChange={(patch) =>
        actions.updateWidgetConfig(widget.id, patch, { historyGroup: historyGroupOf('config', widget.id, patch) })
      }
      onDelete={() => actions.removeWidgets([widget.id])}
      onImageUpload={async (file) => {
        const result = await uploadImage.mutateAsync({ id: screenId, image: file })
        actions.updateWidgetConfig(widget.id, { src: result.url })
        toast.success(t('designer.properties.imageUploadSuccess'))
        return result.url
      }}
    />
  )
}

/**
 * The editor of one screen: header, project sidebar, canvas and property
 * panel around the designer store of the surrounding `DesignerProvider`.
 * It subscribes only to what it lays out itself (screen, widget count, primary
 * selection id). The canvas, inspector, layers and simulator consumers
 * subscribe to their own data, so drags, edits, zoom and live values re-render
 * only them. Autosave writes the screen and widget queries the page reads;
 * memo keeps those writes from re-rendering the whole editor.
 */
export const DesignerWorkspace = memo(function DesignerWorkspace({ screenId }: { screenId: string }) {
  const { t } = useTranslation()
  const currentUser = useAuthStore(selectCurrentUser)
  const actions = useDesignerActions()
  const store = useDesignerStoreApi()
  const screen = useDesignerStore(selectScreen)
  const widgetCount = useDesignerStore(selectWidgetCount)
  const primarySelectedId = useDesignerStore(selectPrimarySelectedId)
  const projectId = screen?.projectId
  const [openCodeAssetId, setOpenCodeAssetId] = useState<string>()
  const [showGrid, setShowGrid] = useState(true)
  const [gridColor, setGridColor] = useState(DEFAULT_GRID_COLOR)
  const [sidebarMode, setSidebarMode] = useState<ProjectSidebarTab>('widgets')
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true)
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)
  const [projectName, setProjectName] = useState<string>()
  const [palettePointerDrop, setPalettePointerDrop] = useState<PalettePointerDrop | null>(null)
  const palettePointerDropIdRef = useRef(0)

  const onlineUsers = useProjectPresence(projectId, currentUser)
  const { project, toggleStatus, publish, statusPending, publishPending } = useDesignerProject(projectId)
  const simulator = useDesignerSimulator(project)
  const { languages, editingLocale, switchDisabled, changeLocale, widgetsForSave, rememberSaved, resetToDefault } =
    useEditingLocale(screenId, projectId)
  const { flush, saveState, hasUnsavedChanges } = useDesignerAutosave({
    screenId,
    locale: editingLocale,
    widgetsForSave,
    onSaved: rememberSaved,
  })
  const commands = useDesignerCommands()

  useKeyboardShortcuts({
    onUndo: commands.undo,
    onRedo: commands.redo,
    onSave: flush,
    onZoomIn: commands.zoomIn,
    onZoomOut: commands.zoomOut,
    onZoomReset: commands.zoomReset,
    onDuplicate: commands.duplicate,
    onCopy: commands.copy,
    onPaste: commands.paste,
    onSelectAll: commands.selectAll,
    onClearSelection: commands.clearSelection,
    onNudge: commands.nudge,
    onToggleLeftSidebar: () => setLeftSidebarOpen((open) => !open),
    onToggleRightSidebar: () => setRightSidebarOpen((open) => !open),
  })

  const handleAgentApplied = useCallback(
    (saved: SavedScreenDesign) => {
      const savedWidgets = toSavedDesignWidgets(saved, screenId)
      resetToDefault(savedWidgets)
      actions.replaceSavedDocument(toDesignerScreen(saved), savedWidgets, saved.designVersion)
    },
    [actions, resetToDefault, screenId],
  )

  const handleProjectLoaded = useCallback((loaded: Project) => setProjectName(loaded.name), [])

  const handleProjectSettingsSaved = useCallback(
    (saved: Project) => {
      setProjectName(saved.name)
      const current = store.getState().screen
      if (!current || (current.width === saved.screenWidth && current.height === saved.screenHeight)) return
      actions.setScreen({ ...current, width: saved.screenWidth, height: saved.screenHeight })
    },
    [actions, store],
  )

  const openCodeAsset = useCallback((id?: string) => {
    setOpenCodeAssetId(id)
    setSidebarMode('code')
    setLeftSidebarOpen(true)
  }, [])

  return (
    <DesignerSimulatorProvider
      projectId={projectId}
      active={simulator.active}
      projectStopped={project?.status === 'STOPPED'}
    >
      <DesignerLayout
        header={
          <DesignerHeader
            onlineUsers={onlineUsers}
            projectName={project?.name ?? projectName}
            projectId={project?.id}
            publishedAt={project?.publishedAt}
            projectStatus={project?.status}
            projectStatusPending={statusPending}
            canControlProject={project?.accessPermission === 'ADMIN'}
            onToggleProject={() => void toggleStatus(simulator.disable)}
            canPublish={project?.accessPermission === 'ADMIN'}
            publishPending={publishPending}
            publishDisabled={hasUnsavedChanges}
            onPublish={() => void publish()}
            screenName={screen?.name}
            screenId={screenId}
            saveState={saveState}
            simulatorEnabled={simulator.active}
            onToggleSimulator={simulator.toggle}
          />
        }
      >
        <div className={cn('h-full shrink-0', !leftSidebarOpen && 'hidden')}>
          {screen?.projectId && (
            <DesignerProjectSidebar
              projectId={screen.projectId}
              screenId={screenId}
              openCodeAssetId={openCodeAssetId}
              onCloseCodeAsset={() => setOpenCodeAssetId(undefined)}
              tab={sidebarMode}
              onTabChange={setSidebarMode}
              onClose={() => setLeftSidebarOpen(false)}
              onProjectLoaded={handleProjectLoaded}
              onProjectSettingsSaved={handleProjectSettingsSaved}
              localizationWriteDisabled={hasUnsavedChanges}
              designerPanel={
                <DesignerSidebar
                  className="w-full border-r-0"
                  hideModeTabs
                  selectedWidgetId={primarySelectedId}
                  onWidgetPointerDrop={(item, point) => {
                    palettePointerDropIdRef.current += 1
                    setPalettePointerDrop({ id: palettePointerDropIdRef.current, item, ...point })
                  }}
                />
              }
              agentPanel={
                <DesignerAgentPanel
                  screenId={screenId}
                  screenName={screen.name}
                  widgetCount={widgetCount}
                  onApplied={handleAgentApplied}
                />
              }
            />
          )}
        </div>

        {!leftSidebarOpen && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setLeftSidebarOpen(true)}
            title={t('designer.sidebar.expandSidebar')}
            aria-label={t('designer.sidebar.expandSidebar')}
            className={cn(EDGE_TOGGLE_CLASS_NAME, 'left-0 rounded-r-md border-l-0')}
          >
            <PanelLeftOpen size={16} />
          </Button>
        )}

        <DesignerCanvas
          showGrid={showGrid}
          gridColor={gridColor}
          runtime={simulator.active}
          locale={editingLocale}
          projectLanguages={languages}
          localeSwitchPending={switchDisabled}
          onLocaleChange={changeLocale}
          palettePointerDrop={palettePointerDrop}
        />

        {!rightSidebarOpen && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setRightSidebarOpen(true)}
            title={t('designerHeader.toggleRightOpen')}
            aria-label={t('designerHeader.toggleRightOpen')}
            className={cn(EDGE_TOGGLE_CLASS_NAME, 'right-0 rounded-l-md border-r-0')}
          >
            <PanelRightOpen size={16} />
          </Button>
        )}

        <div className={cn('h-full shrink-0 z-20', !rightSidebarOpen && 'hidden')}>
          <DesignerRightSidebar
            onClose={() => setRightSidebarOpen(false)}
            designPanel={
              <DesignerInspector
                screenId={screenId}
                showGrid={showGrid}
                gridColor={gridColor}
                onShowGridChange={setShowGrid}
                onGridColorChange={setGridColor}
                onOpenCode={openCodeAsset}
              />
            }
          />
        </div>
      </DesignerLayout>
    </DesignerSimulatorProvider>
  )
})
