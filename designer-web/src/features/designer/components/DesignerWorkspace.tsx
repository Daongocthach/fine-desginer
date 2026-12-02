import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { PanelRightOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { PublishProjectDialog } from '@/features/projects/components/PublishProjectDialog'
import { ProjectReleasesDialog } from '@/features/projects/components/releases/ProjectReleasesDialog'
import type { Project } from '@/features/projects/types'
import { useProjectTags } from '@/features/tags/hooks'
import type { SavedScreenDesign } from '@/features/screens/types'
import { iconSetOf, type IconSet } from '@/features/widgets/utils/scada-symbols.utils'
import { DesignerLayout } from '@/layouts/DesignerLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { SIDEBAR_WIDTH_LIMITS, useDesignerPreferences } from '../stores/designer-preferences.store'
import { DesignerSaveFlushContext } from '../designer-save.context'
import { useActiveOnlineUsers } from '../hooks/useActiveOnlineUsers'
import { useAgentLiveChanges } from '../hooks/useAgentLiveChanges'
import { useDesignerAutosave } from '../hooks/useDesignerAutosave'
import { useDesignerCollaboration } from '../hooks/useDesignerCollaboration'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerProject } from '../hooks/useDesignerProject'
import { useDesignerRemoteSync } from '../hooks/useDesignerRemoteSync'
import { useDesignerSimulator } from '../hooks/useDesignerSimulator'
import { useEditingLocale } from '../hooks/useEditingLocale'
import { useModel3DEditorRoute } from '../hooks/useModel3DEditorRoute'
import { useSaveConflictToast } from '../hooks/useSaveConflictToast'
import { useWorkspaceShortcuts } from '../hooks/useWorkspaceShortcuts'
import { useWorkspaceSidebars } from '../hooks/useWorkspaceSidebars'
import { useWorkspaceSymbols } from '../hooks/useWorkspaceSymbols'
import { selectPrimarySelectedId, selectScreen, selectWidgetCount } from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import type { DesignerPaletteItem } from '../constants/palette.constants'
import { toDesignerScreen, toSavedDesignWidgets } from '../utils/design-payload.utils'
import { iconSelectionToPaletteItem } from '../utils/icon-insert.utils'
import { formatShortcut } from '../utils/shortcut.utils'
import { BulkBindingDialog } from './BulkBindingDialog'
import { DesignerAgentPanel } from './DesignerAgentPanel'
import { DesignerCanvas } from './DesignerCanvas'
import { DesignerHeader } from './DesignerHeader'
import { DesignerInspector } from './DesignerInspector'
import { DesignerMobileTabBar } from './DesignerMobileTabBar'
import { DesignerProjectSidebar } from './DesignerProjectSidebar'
import { DesignerRightSidebar } from './DesignerRightSidebar'
import { DesignerSidebar, type PalettePointerDrop } from './DesignerSidebar'
import { DesignerSimulatorProvider } from './DesignerSimulatorProvider'
import { HeaderHistoryButtons } from './header/HeaderHistoryButtons'
import { HeaderZoomControl } from './header/HeaderZoomControl'
import { IconPickerDialog } from './IconPickerDialog'
import { McpDraftNotice } from './McpDraftNotice'
import { Model3DFullEditor } from './model-3d-editor/Model3DFullEditor'
import { SaveSymbolDialog } from './SaveSymbolDialog'
import { ShortcutsDialog } from './ShortcutsDialog'
import { SidebarResizer } from './SidebarResizer'
import { ProjectNavBar } from './sidebar/ProjectNavBar'
import { SidebarCollapseChip } from './sidebar/SidebarCollapseChip'
import { SidebarFrame } from './workspace/SidebarFrame'
import { WorkspaceSymbolDialogs } from './workspace/WorkspaceSymbolDialogs'

/** Tab on the screen edge that reopens the collapsed property panel. */
const EDGE_TOGGLE_CLASS_NAME =
  'absolute top-1 right-0 z-40 h-9 w-7 rounded-none rounded-l-md border border-r-0 border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground'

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
  const sidebars = useWorkspaceSidebars()
  const { phoneLayout, leftSidebarOpen, rightSidebarOpen, setLeftSidebarOpen, setRightSidebarOpen } = sidebars
  const [openCodeAssetId, setOpenCodeAssetId] = useState<string>()
  const [zoomTarget, setZoomTarget] = useState<{ id: number; widgetIds: readonly string[] } | null>(null)
  const zoomTargetIdRef = useRef(0)
  const [fitRequest, setFitRequest] = useState(0)

  /** Zooms the canvas so that the widget(s) fit in view, centred. */
  const handleZoomToWidget = useCallback((widgetIds: string | readonly string[]) => {
    zoomTargetIdRef.current += 1
    setZoomTarget({ id: zoomTargetIdRef.current, widgetIds: typeof widgetIds === 'string' ? [widgetIds] : widgetIds })
  }, [])
  const requestFitToWindow = useCallback(() => setFitRequest((count) => count + 1), [])

  // `?select=<widgetId>[,<widgetId>...]` (e.g. a code usage or "where used" of a tag) selects those widgets once loaded.
  // While the next screen loads this editor stays on screen; its request is left for that screen.
  const [searchParams, setSearchParams] = useSearchParams()
  const routeScreenId = useParams<{ screenId: string }>().screenId
  const selectRequest = routeScreenId === screenId ? searchParams.get('select') : null
  useEffect(() => {
    if (!selectRequest || !widgetCount) return
    const widgetIds = new Set(store.getState().widgets.map((widget) => widget.id))
    const existing = selectRequest.split(',').filter((id) => widgetIds.has(id))
    if (existing.length) {
      actions.select(existing)
      handleZoomToWidget(existing)
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('select')
        return next
      },
      { replace: true },
    )
  }, [actions, handleZoomToWidget, selectRequest, setSearchParams, store, widgetCount])

  const showGrid = useDesignerPreferences((prefs) => prefs.showGrid)
  const gridColor = useDesignerPreferences((prefs) => prefs.gridColor)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const setShowGrid = useCallback((value: boolean) => setPreference('showGrid', value), [setPreference])
  const setGridColor = useCallback((value: string) => setPreference('gridColor', value), [setPreference])

  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [releasesOpen, setReleasesOpen] = useState(false)
  const [bulkBindingOpen, setBulkBindingOpen] = useState(false)
  const [saveSymbolOpen, setSaveSymbolOpen] = useState(false)
  const [iconPicker, setIconPicker] = useState<{ open: boolean; source: IconSet }>({ open: false, source: 'lucide' })
  const [projectName, setProjectName] = useState<string>()
  const [palettePointerDrop, setPalettePointerDrop] = useState<PalettePointerDrop | null>(null)
  const palettePointerDropIdRef = useRef(0)
  const handledPaletteDropRef = useRef(0)
  const dropPaletteItem = (item: DesignerPaletteItem, point?: { clientX: number; clientY: number }) => {
    palettePointerDropIdRef.current += 1
    setPalettePointerDrop({ id: palettePointerDropIdRef.current, item, ...point })
  }
  // Phones: a widget inserted from the sheet lands under it, so the sheet gets out of the way.
  useEffect(() => {
    if (!palettePointerDrop || handledPaletteDropRef.current === palettePointerDrop.id) return
    handledPaletteDropRef.current = palettePointerDrop.id
    if (phoneLayout) setPreference('leftSidebarOpen', false)
  }, [palettePointerDrop, phoneLayout, setPreference])

  const activeOnlineUsers = useActiveOnlineUsers(projectId, currentUser)
  const { project, toggleStatus, publish, publishOpen, closePublish, statusPending, publishPending } =
    useDesignerProject(projectId)
  const simulator = useDesignerSimulator(project)
  const {
    languages,
    editingLocale,
    switchDisabled,
    changeLocale,
    widgetsForSave,
    rememberSaved,
    resetToDefault,
    reloadLatest,
  } = useEditingLocale(screenId, projectId)
  const { onAgentSaved, showChanges: showAgentChanges } = useAgentLiveChanges(reloadLatest)
  const collaboration = useDesignerCollaboration(screenId, editingLocale, undefined, onAgentSaved)
  const { flush, saveState, hasUnsavedChanges } = useDesignerAutosave({
    screenId,
    locale: editingLocale,
    widgetsForSave,
    onSaved: rememberSaved,
    collaboration,
    readOnly: project?.accessPermission === 'VIEW',
  })
  useDesignerRemoteSync(screenId, reloadLatest)
  const saveConflict = useSaveConflictToast(screenId, reloadLatest)
  const commands = useDesignerCommands()
  const tagsQuery = useProjectTags(projectId)
  const symbols = useWorkspaceSymbols(projectId, tagsQuery.data)

  const openBulkBinding = useCallback(() => setBulkBindingOpen(true), [])
  const openSaveSymbol = useCallback(() => setSaveSymbolOpen(true), [])
  const openShortcuts = useCallback(() => setShortcutsOpen(true), [])

  const model3DEditor = useModel3DEditorRoute()
  const editing3DWidgetId = routeScreenId === screenId ? model3DEditor.widgetId : null

  useWorkspaceShortcuts({
    model3DEditorOpen: Boolean(editing3DWidgetId),
    commands,
    onSave: flush,
    onToggleLeftSidebar: () => setLeftSidebarOpen((open) => !open),
    onToggleRightSidebar: () => setRightSidebarOpen((open) => !open),
    onShowShortcuts: openShortcuts,
  })

  const handleAgentApplied = useCallback(
    (saved: SavedScreenDesign) => {
      const before = store.getState().widgets
      const savedWidgets = toSavedDesignWidgets(saved, screenId)
      resetToDefault(savedWidgets)
      actions.replaceSavedDocument(toDesignerScreen(saved), savedWidgets, saved.designVersion)
      // The caller announces the change; selecting it shows what the AI touched.
      showAgentChanges(before, true)
    },
    [actions, resetToDefault, screenId, showAgentChanges, store],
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

  const { showSidebarTab } = sidebars
  const openCodeAsset = useCallback(
    (id?: string) => {
      setOpenCodeAssetId(id)
      showSidebarTab('code')
    },
    [showSidebarTab],
  )
  const openProjectSettings = useCallback(() => showSidebarTab('settings'), [showSidebarTab])

  const { activeMobileTab } = sidebars
  const leftSheetTab = activeMobileTab === 'screens' || activeMobileTab === 'insert' ? activeMobileTab : 'more'

  return (
    <DesignerSaveFlushContext.Provider value={flush}>
      <DesignerSimulatorProvider
        projectId={projectId}
        active={simulator.active}
        projectStopped={project?.status === 'STOPPED'}
      >
        <DesignerLayout
          rail={
            projectId &&
            !phoneLayout && (
              <ProjectNavBar
                isItemActive={sidebars.isNavItemActive}
                onSelect={sidebars.selectProjectNav}
                sidebarOpen={leftSidebarOpen}
                onToggleSidebar={() => setLeftSidebarOpen((open) => !open)}
              />
            )
          }
          header={
            <DesignerHeader
              onlineUsers={activeOnlineUsers}
              projectName={project?.name ?? projectName}
              projectId={project?.id}
              publishedAt={project?.publishedAt}
              runtimePort={project?.runtimePort}
              projectStatus={project?.status}
              projectStatusPending={statusPending}
              canControlProject={project?.accessPermission === 'ADMIN'}
              onToggleProject={() => void toggleStatus(simulator.disable)}
              canPublish={project?.accessPermission === 'ADMIN'}
              publishPending={publishPending}
              publishDisabled={hasUnsavedChanges}
              onPublish={publish}
              onShowReleases={() => setReleasesOpen(true)}
              screenName={screen?.name}
              screenId={screenId}
              saveState={project?.accessPermission === 'VIEW' ? 'readOnly' : saveConflict ? 'conflict' : saveState}
              simulatorEnabled={simulator.active}
              onToggleSimulator={simulator.toggle}
              onBeforePreview={flush}
              history={<HeaderHistoryButtons />}
              hideBrand={Boolean(projectId) && !phoneLayout}
              canvasControls={<HeaderZoomControl onFitToWindow={requestFitToWindow} />}
            />
          }
          footer={
            phoneLayout &&
            projectId && (
              <DesignerMobileTabBar
                active={activeMobileTab}
                hasSelection={Boolean(primarySelectedId)}
                onSelect={sidebars.selectMobileTab}
                onSelectMore={sidebars.selectProjectNav}
              />
            )
          }
        >
          <SidebarFrame
            phone={phoneLayout}
            open={leftSidebarOpen}
            width={sidebars.leftPanelWidth}
            // Above the canvas rulers (z-30, later in the DOM), which would otherwise cover the collapse tab.
            className="z-40"
            sheetLabel={t(`designer.mobile.tabs.${leftSheetTab}`)}
            sheetExpanded={sidebars.sheetExpanded}
            onSheetExpandedChange={sidebars.setSheetExpanded}
            onClose={() => setLeftSidebarOpen(false)}
          >
            {screen && projectId && (
              <DesignerProjectSidebar
                projectId={projectId}
                screenId={screenId}
                openCodeAssetId={openCodeAssetId}
                onCloseCodeAsset={() => setOpenCodeAssetId(undefined)}
                tab={sidebars.sidebarMode}
                onShowTab={showSidebarTab}
                onProjectLoaded={handleProjectLoaded}
                onProjectSettingsSaved={handleProjectSettingsSaved}
                localizationWriteDisabled={hasUnsavedChanges}
                translatedEditingLanguage={
                  languages.find((language) => language.locale === editingLocale && !language.isDefault)?.displayName
                }
                designerPanel={
                  <DesignerSidebar
                    className="w-full border-r-0"
                    hideModeTabs
                    selectedWidgetId={primarySelectedId}
                    symbolItems={symbols.symbolItems}
                    onSymbolAction={symbols.handleSymbolAction}
                    onWidgetClick={(item) => {
                      if (item.type.toUpperCase() === 'ICON') {
                        setIconPicker({ open: true, source: iconSetOf(item.defaultConfig ?? {}) })
                        return
                      }
                      dropPaletteItem(item)
                    }}
                    onWidgetPointerDrop={dropPaletteItem}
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
          </SidebarFrame>

          {leftSidebarOpen && !phoneLayout && (
            <SidebarResizer
              side="left"
              width={sidebars.leftPanelWidth}
              min={sidebars.leftWidthLimits.min}
              max={sidebars.leftWidthLimits.max}
              label={t('designer.tools.resizeLeftSidebar')}
              onResize={sidebars.setLeftPanelWidth}
            />
          )}
          {/* Without a project there is no activity bar, so keep an edge handle to reopen the sidebar. */}
          {!leftSidebarOpen && !phoneLayout && !projectId && (
            <SidebarCollapseChip collapsed onClick={() => setLeftSidebarOpen(true)} className="left-1 top-[22px]" />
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
            zoomTarget={zoomTarget}
            fitRequest={fitRequest}
            commands={commands}
            tags={tagsQuery.data}
            onBulkBinding={openBulkBinding}
            onRepeatForTags={symbols.openTagArray}
            onSaveComponent={projectId ? openSaveSymbol : undefined}
            onShowShortcuts={openShortcuts}
            onSymbolInsert={symbols.insertSymbol}
          />

          {!rightSidebarOpen && !phoneLayout && (
            <SimpleTooltip content={`${t('designerHeader.toggleRightOpen')} (${formatShortcut(['mod', '\\'])})`}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setRightSidebarOpen(true)}
                aria-label={t('designerHeader.toggleRightOpen')}
                className={EDGE_TOGGLE_CLASS_NAME}
              >
                <PanelRightOpen size={16} />
              </Button>
            </SimpleTooltip>
          )}

          {rightSidebarOpen && !phoneLayout && (
            <SidebarResizer
              side="right"
              width={sidebars.rightSidebarWidth}
              min={SIDEBAR_WIDTH_LIMITS.right.min}
              max={SIDEBAR_WIDTH_LIMITS.right.max}
              label={t('designer.tools.resizeRightSidebar')}
              onResize={sidebars.setRightSidebarWidth}
            />
          )}
          <SidebarFrame
            phone={phoneLayout}
            open={rightSidebarOpen}
            width={sidebars.rightSidebarWidth}
            className="z-30"
            sheetLabel={t('designer.mobile.tabs.properties')}
            sheetExpanded={sidebars.sheetExpanded}
            onSheetExpandedChange={sidebars.setSheetExpanded}
            onClose={() => setRightSidebarOpen(false)}
          >
            <DesignerRightSidebar
              tab={sidebars.rightSidebarTab}
              onTabChange={sidebars.setRightSidebarTab}
              onClose={() => setRightSidebarOpen(false)}
              onZoomToWidget={handleZoomToWidget}
              renderInspector={(tab) => (
                <DesignerInspector
                  tab={tab}
                  screenId={screenId}
                  showGrid={showGrid}
                  gridColor={gridColor}
                  onShowGridChange={setShowGrid}
                  onGridColorChange={setGridColor}
                  onOpenCode={openCodeAsset}
                  onBulkBinding={openBulkBinding}
                  onRepeatForTags={symbols.openTagArray}
                  onSaveComponent={openSaveSymbol}
                  onOpenProjectSettings={openProjectSettings}
                />
              )}
            />
          </SidebarFrame>
        </DesignerLayout>
        {editing3DWidgetId && (
          <Model3DFullEditor
            widgetId={editing3DWidgetId}
            projectId={projectId}
            onClose={model3DEditor.close}
            onOpenCode={openCodeAsset}
            simulatorEnabled={simulator.active}
            onToggleSimulator={simulator.toggle}
          />
        )}
        <McpDraftNotice screenId={screenId} onApplied={handleAgentApplied} />
        <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        <PublishProjectDialog project={publishOpen ? (project ?? null) : null} onClose={closePublish} />
        <ProjectReleasesDialog
          project={releasesOpen ? (project ?? null) : null}
          onClose={() => setReleasesOpen(false)}
        />
        <BulkBindingDialog open={bulkBindingOpen} onOpenChange={setBulkBindingOpen} projectId={projectId} />
        <SaveSymbolDialog open={saveSymbolOpen} onOpenChange={setSaveSymbolOpen} projectId={projectId} />
        <WorkspaceSymbolDialogs projectId={projectId} tags={tagsQuery.data ?? []} {...symbols.dialogs} />
        <IconPickerDialog
          open={iconPicker.open}
          source={iconPicker.source}
          onOpenChange={(open) => setIconPicker((current) => ({ ...current, open }))}
          onSelect={(selection) => dropPaletteItem(iconSelectionToPaletteItem(selection, t))}
        />
      </DesignerSimulatorProvider>
    </DesignerSaveFlushContext.Provider>
  )
})
