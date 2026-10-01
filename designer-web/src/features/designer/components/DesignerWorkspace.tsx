import { memo, useCallback, useRef, useState } from 'react'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import type { Project } from '@/features/projects/types'
import { useUploadScreenImage } from '@/features/screens/hooks'
import type { SavedScreenDesign } from '@/features/screens/types'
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
  selectScreen,
  selectSelectedWidget,
  selectSnapToGrid,
  selectWidgets,
  selectZoom,
} from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { toDesignerScreen, toSavedDesignWidgets } from '../utils/design-payload.utils'
import { applyScreenProperty, isScreenPropertyKey } from '../utils/screen-properties.utils'
import { DesignerAgentPanel } from './DesignerAgentPanel'
import { DesignerCanvas } from './DesignerCanvas'
import { DesignerHeader } from './DesignerHeader'
import { DesignerProjectSidebar, type ProjectSidebarTab } from './DesignerProjectSidebar'
import { DesignerRightSidebar } from './DesignerRightSidebar'
import { DesignerSidebar, type PalettePointerDrop } from './DesignerSidebar'
import { PropertyPanel } from './PropertyPanel'
import { WidgetPropertyPanel } from './WidgetPropertyPanel'

/** Tab on the screen edge that reopens a collapsed sidebar. */
const EDGE_TOGGLE_CLASS_NAME =
  'absolute top-3 z-30 h-9 w-7 rounded-none border border-slate-300 bg-white/95 text-slate-600 shadow-md transition-all hover:w-8 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#080e1a]/95 dark:text-slate-400 dark:hover:bg-[#112344] dark:hover:text-white'

/**
 * The editor of one screen: header, project sidebar, canvas and property
 * panel around the designer store of the surrounding `DesignerProvider`.
 * Autosave writes the screen and widget queries the page reads; memo keeps
 * those writes from re-rendering the whole editor.
 */
export const DesignerWorkspace = memo(function DesignerWorkspace({ screenId }: { screenId: string }) {
  const { t } = useTranslation()
  const currentUser = useAuthStore(selectCurrentUser)
  const actions = useDesignerActions()
  const screen = useDesignerStore(selectScreen)
  const widgets = useDesignerStore(selectWidgets)
  const selectedWidget = useDesignerStore(selectSelectedWidget)
  const zoom = useDesignerStore(selectZoom)
  const gridSize = useDesignerStore(selectGridSize)
  const snapToGrid = useDesignerStore(selectSnapToGrid)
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
  const simulator = useDesignerSimulator(projectId, project)
  const { languages, editingLocale, switchDisabled, changeLocale, widgetsForSave, rememberSaved, resetToDefault } =
    useEditingLocale(screenId, projectId)
  const { flush, saveState, hasUnsavedChanges } = useDesignerAutosave({
    screenId,
    locale: editingLocale,
    widgetsForSave,
    onSaved: rememberSaved,
  })
  const commands = useDesignerCommands()
  const uploadImage = useUploadScreenImage()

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
      if (!screen || (screen.width === saved.screenWidth && screen.height === saved.screenHeight)) return
      actions.setScreen({ ...screen, width: saved.screenWidth, height: saved.screenHeight })
    },
    [actions, screen],
  )

  const handleScreenChange = (key: string, value: string | number | boolean) => {
    if (!screen) return
    if (key === 'gridSize') actions.setGrid(Number(value), undefined)
    else if (key === 'snapToGrid') actions.setGrid(undefined, Boolean(value))
    else if (key === 'showGrid') setShowGrid(Boolean(value))
    else if (key === 'gridColor') setGridColor(String(value))
    else if (isScreenPropertyKey(key)) {
      const next = applyScreenProperty(screen, key, value)
      if (next) actions.setScreen(next)
    }
  }

  const openCodeAsset = (id?: string) => {
    setOpenCodeAssetId(id)
    setSidebarMode('code')
    setLeftSidebarOpen(true)
  }

  return (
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
          zoom={Math.round(zoom * 100)}
          onZoomChange={(value) => actions.setZoom(value / 100)}
          saveState={saveState}
          simulatorEnabled={simulator.active}
          simulatorStatus={simulator.status}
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
            tagValues={simulator.tagValues}
            onProjectLoaded={handleProjectLoaded}
            onProjectSettingsSaved={handleProjectSettingsSaved}
            localizationWriteDisabled={hasUnsavedChanges}
            designerPanel={
              <DesignerSidebar
                className="w-full border-r-0"
                hideModeTabs
                selectedWidgetId={selectedWidget?.id ?? null}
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
                widgetCount={widgets.length}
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
        tagValues={simulator.tagValues}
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
            selectedWidget ? (
              <WidgetPropertyPanel
                onOpenCode={openCodeAsset}
                widget={selectedWidget}
                widgets={widgets}
                projectId={screen?.projectId}
                onChange={(patch) => actions.updateWidget(selectedWidget.id, patch)}
                onConfigChange={(patch) => actions.updateWidgetConfig(selectedWidget.id, patch)}
                onDelete={() => actions.removeWidgets([selectedWidget.id])}
                onImageUpload={async (file) => {
                  const result = await uploadImage.mutateAsync({ id: screenId, image: file })
                  actions.updateWidgetConfig(selectedWidget.id, { src: result.url })
                  toast.success(t('designer.properties.imageUploadSuccess'))
                  return result.url
                }}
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
            )
          }
        />
      </div>
    </DesignerLayout>
  )
})
