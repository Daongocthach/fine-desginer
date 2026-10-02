import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import type { Project } from '@/features/projects/types'
import { useUploadScreenImage } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import type { SavedScreenDesign } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { DesignerLayout } from '@/layouts/DesignerLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'
import { LAYOUT_TEMPLATES, TEMPLATE_SYMBOL_PREFIX } from '../constants/layout-templates.constants'
import { SYMBOL_PALETTE_TYPE, type DesignerPaletteItem } from '../constants/palette.constants'
import { useDeleteProjectSymbol, useProjectSymbols } from '../hooks/useProjectSymbols'
import { SIDEBAR_WIDTH_LIMITS, useDesignerPreferences } from '../stores/designer-preferences.store'
import { buildLayoutTemplate } from '../utils/layout-templates.utils'
import { instantiateSymbol, parseSymbolDefinition, type SymbolDefinition } from '../utils/symbol.utils'
import { isContainer } from '../utils/widget-arrange.utils'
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
  selectSelectedIds,
  selectSelectedWidget,
  selectSnapToGrid,
  selectWidgetCount,
  selectWidgets,
} from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { toDesignerScreen, toSavedDesignWidgets } from '../utils/design-payload.utils'
import { applyScreenProperty, isScreenPropertyKey } from '../utils/screen-properties.utils'
import { BulkBindingDialog } from './BulkBindingDialog'
import { DesignerAgentPanel } from './DesignerAgentPanel'
import { DesignerCanvas } from './DesignerCanvas'
import { DesignerHeader } from './DesignerHeader'
import { DesignerProjectSidebar, type ProjectSidebarTab } from './DesignerProjectSidebar'
import { DesignerRightSidebar } from './DesignerRightSidebar'
import { DesignerSidebar, type PalettePointerDrop } from './DesignerSidebar'
import { DesignerSimulatorProvider } from './DesignerSimulatorProvider'
import { MultiWidgetPropertyPanel } from './MultiWidgetPropertyPanel'
import { PropertyPanel } from './PropertyPanel'
import { SaveSymbolDialog } from './SaveSymbolDialog'
import { ShortcutsDialog } from './ShortcutsDialog'
import { SidebarResizer } from './SidebarResizer'
import { ProjectTemplatesTab } from './sidebar/ProjectTemplatesTab'
import { TagArrayDialog } from './TagArrayDialog'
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
  onBulkBinding: () => void
  onRepeatForTags: () => void
  onSaveComponent: () => void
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
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
}: DesignerInspectorProps) {
  const actions = useDesignerActions()
  const screen = useDesignerStore(selectScreen)
  const selectedWidget = useDesignerStore(selectSelectedWidget)
  const multipleSelected = useDesignerStore((state) => selectSelectedIds(state).length > 1)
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
      {multipleSelected ? (
        <MultiWidgetPropertyPanel
          onBulkBinding={onBulkBinding}
          onRepeatForTags={onRepeatForTags}
          onSaveComponent={onSaveComponent}
        />
      ) : selectedWidget ? (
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
  const showGrid = useDesignerPreferences((prefs) => prefs.showGrid)
  const gridColor = useDesignerPreferences((prefs) => prefs.gridColor)
  const leftSidebarOpen = useDesignerPreferences((prefs) => prefs.leftSidebarOpen)
  const rightSidebarOpen = useDesignerPreferences((prefs) => prefs.rightSidebarOpen)
  const leftSidebarWidth = useDesignerPreferences((prefs) => prefs.leftSidebarWidth)
  const rightSidebarWidth = useDesignerPreferences((prefs) => prefs.rightSidebarWidth)
  const recentWidgetTypes = useDesignerPreferences((prefs) => prefs.recentWidgetTypes)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const setShowGrid = useCallback((value: boolean) => setPreference('showGrid', value), [setPreference])
  const setGridColor = useCallback((value: string) => setPreference('gridColor', value), [setPreference])
  const setLeftSidebarOpen = useCallback(
    (value: boolean | ((open: boolean) => boolean)) =>
      setPreference(
        'leftSidebarOpen',
        typeof value === 'function' ? value(useDesignerPreferences.getState().leftSidebarOpen) : value,
      ),
    [setPreference],
  )
  const setRightSidebarOpen = useCallback(
    (value: boolean | ((open: boolean) => boolean)) =>
      setPreference(
        'rightSidebarOpen',
        typeof value === 'function' ? value(useDesignerPreferences.getState().rightSidebarOpen) : value,
      ),
    [setPreference],
  )
  const [sidebarMode, setSidebarMode] = useState<ProjectSidebarTab>('widgets')
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [bulkBindingOpen, setBulkBindingOpen] = useState(false)
  const [saveSymbolOpen, setSaveSymbolOpen] = useState(false)
  const [tagArray, setTagArray] = useState<{
    open: boolean
    template: { name: string; definition: SymbolDefinition } | null
  }>({
    open: false,
    template: null,
  })
  const [symbolToDelete, setSymbolToDelete] = useState<{ id: string; name: string } | null>(null)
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
  const tagsQuery = useProjectTags(projectId)
  const symbolsQuery = useProjectSymbols(projectId)
  const deleteSymbol = useDeleteProjectSymbol(projectId)
  const symbols = useMemo(
    () =>
      (symbolsQuery.data ?? []).flatMap((symbol) => {
        const definition = parseSymbolDefinition(symbol.definition)
        return definition ? [{ symbol, definition }] : []
      }),
    [symbolsQuery.data],
  )
  const symbolItems = useMemo<DesignerPaletteItem[]>(
    () =>
      symbols.map(({ symbol, definition }) => ({
        type: SYMBOL_PALETTE_TYPE,
        symbolId: symbol.id,
        label: symbol.name,
        category: 'components',
        description:
          [symbol.category, symbol.description].filter(Boolean).join(' · ') ||
          t('designer.symbols.widgetCount', { count: definition.widgets.length }),
        defaultSize: { width: definition.width, height: definition.height },
      })),
    [symbols, t],
  )

  /**
   * Inserts a layout template. Full-screen templates cover the screen and
   * follow its size. Sections dropped at `at` join the container under that
   * point; inserted from the template gallery (no `at`) they join the selected
   * container, or go to the middle of the screen. The container's auto layout
   * then places them.
   */
  const insertTemplate = useCallback(
    (key: string, dropAt?: { x: number; y: number }) => {
      const template = LAYOUT_TEMPLATES.find((item) => item.key === key)
      const state = store.getState()
      if (!template || !state.screen) return
      const { screen } = state
      const size = template.fullScreen ? { width: screen.width, height: screen.height } : template.size
      const definition = buildLayoutTemplate(template.key, t, size)
      const containers = state.widgets.filter((widget) => isContainer(widget) && widget.type.toUpperCase() !== 'POPUP')
      const selected =
        state.selectedIds.length === 1 ? containers.find((widget) => widget.id === state.selectedIds[0]) : undefined
      const at =
        dropAt ??
        (selected
          ? { x: selected.x + selected.width / 2, y: selected.y + selected.height / 2 }
          : { x: screen.width / 2, y: screen.height / 2 })
      const parent = template.fullScreen
        ? undefined
        : ((!dropAt ? selected : undefined) ??
          [...containers]
            .reverse()
            .find(
              (widget) =>
                at.x >= widget.x &&
                at.x <= widget.x + widget.width &&
                at.y >= widget.y &&
                at.y <= widget.y + widget.height,
            ))
      const origin = template.fullScreen
        ? { x: 0, y: 0 }
        : {
            x: Math.round(Math.max(0, Math.min(screen.width - size.width, at.x - size.width / 2))),
            y: Math.round(Math.max(0, Math.min(screen.height - size.height, at.y - size.height / 2))),
          }
      const baseZ = Math.max(0, ...state.widgets.map((widget) => widget.zIndex)) + 1
      const created = instantiateSymbol(definition, origin, screen.id, baseZ, { parentWidgetId: parent?.id ?? null })
      state.actions.applyChanges({
        add: created,
        select: created
          .filter((widget) => widget.parentWidgetId === (parent?.id ?? null))
          .flatMap((widget) => (widget.id ? [widget.id] : [])),
      })
    },
    [store, t],
  )

  const openBulkBinding = useCallback(() => setBulkBindingOpen(true), [])
  const openTagArray = useCallback(() => setTagArray({ open: true, template: null }), [])
  const openSaveSymbol = useCallback(() => setSaveSymbolOpen(true), [])
  const openShortcuts = useCallback(() => setShortcutsOpen(true), [])

  /** Inserts a saved component centered on `at` (screen pixels). */
  const insertSymbol = useCallback(
    (symbolId: string, at: { x: number; y: number }) => {
      if (symbolId.startsWith(TEMPLATE_SYMBOL_PREFIX)) {
        insertTemplate(symbolId.slice(TEMPLATE_SYMBOL_PREFIX.length), at)
        return
      }
      const entry = symbols.find((item) => item.symbol.id === symbolId)
      const state = store.getState()
      if (!entry || !state.screen) return
      const { definition } = entry
      const x = Math.max(0, Math.min(state.screen.width - definition.width, at.x - definition.width / 2))
      const y = Math.max(0, Math.min(state.screen.height - definition.height, at.y - definition.height / 2))
      const snap = (value: number) =>
        state.snapToGrid ? Math.round(value / state.gridSize) * state.gridSize : Math.round(value)
      const baseZ = Math.max(0, ...state.widgets.map((widget) => widget.zIndex)) + 1
      const created = instantiateSymbol(definition, { x: snap(x), y: snap(y) }, state.screen.id, baseZ)
      state.actions.applyChanges({
        add: created,
        select: created.filter((widget) => !widget.parentWidgetId).flatMap((widget) => (widget.id ? [widget.id] : [])),
      })
    },
    [insertTemplate, store, symbols],
  )

  const handleSymbolAction = useCallback(
    (symbolId: string, action: 'repeat' | 'delete') => {
      const entry = symbols.find((item) => item.symbol.id === symbolId)
      if (!entry) return
      if (action === 'repeat')
        setTagArray({ open: true, template: { name: entry.symbol.name, definition: entry.definition } })
      else setSymbolToDelete({ id: entry.symbol.id, name: entry.symbol.name })
    },
    [symbols],
  )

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
    onCut: commands.cut,
    onDelete: commands.deleteSelection,
    onGroup: commands.group,
    onUngroup: commands.ungroup,
    onArrange: commands.arrange,
    onAlign: commands.align,
    onToggleLock: commands.toggleLock,
    onToggleVisible: commands.toggleVisible,
    onShowShortcuts: openShortcuts,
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

  const openCodeAsset = useCallback(
    (id?: string) => {
      setOpenCodeAssetId(id)
      setSidebarMode('code')
      setLeftSidebarOpen(true)
    },
    [setLeftSidebarOpen],
  )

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
            onBeforePreview={flush}
          />
        }
      >
        <div
          className={cn('h-full shrink-0', !leftSidebarOpen && 'hidden')}
          style={{ width: sidebarMode === 'agent' ? Math.max(leftSidebarWidth, 480) : leftSidebarWidth }}
        >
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
              templatesPanel={
                <ProjectTemplatesTab
                  screenWidth={screen.width}
                  screenHeight={screen.height}
                  onInsert={insertTemplate}
                />
              }
              designerPanel={
                <DesignerSidebar
                  className="w-full border-r-0"
                  hideModeTabs
                  selectedWidgetId={primarySelectedId}
                  recentTypes={recentWidgetTypes}
                  symbolItems={symbolItems}
                  onSymbolAction={handleSymbolAction}
                  onWidgetClick={(item) => {
                    palettePointerDropIdRef.current += 1
                    setPalettePointerDrop({ id: palettePointerDropIdRef.current, item })
                  }}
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

        {leftSidebarOpen && (
          <SidebarResizer
            side="left"
            width={leftSidebarWidth}
            min={SIDEBAR_WIDTH_LIMITS.left.min}
            max={SIDEBAR_WIDTH_LIMITS.left.max}
            label={t('designer.tools.resizeLeftSidebar')}
            onResize={(width) => setPreference('leftSidebarWidth', width)}
          />
        )}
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
          commands={commands}
          tags={tagsQuery.data}
          onBulkBinding={openBulkBinding}
          onRepeatForTags={openTagArray}
          onSaveComponent={projectId ? openSaveSymbol : undefined}
          onShowShortcuts={openShortcuts}
          onSymbolInsert={insertSymbol}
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

        {rightSidebarOpen && (
          <SidebarResizer
            side="right"
            width={rightSidebarWidth}
            min={SIDEBAR_WIDTH_LIMITS.right.min}
            max={SIDEBAR_WIDTH_LIMITS.right.max}
            label={t('designer.tools.resizeRightSidebar')}
            onResize={(width) => setPreference('rightSidebarWidth', width)}
          />
        )}
        <div className={cn('z-20 h-full shrink-0', !rightSidebarOpen && 'hidden')} style={{ width: rightSidebarWidth }}>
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
                onBulkBinding={openBulkBinding}
                onRepeatForTags={openTagArray}
                onSaveComponent={openSaveSymbol}
              />
            }
          />
        </div>
      </DesignerLayout>
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <BulkBindingDialog open={bulkBindingOpen} onOpenChange={setBulkBindingOpen} projectId={projectId} />
      <TagArrayDialog
        open={tagArray.open}
        template={tagArray.template}
        onOpenChange={(open) => setTagArray((current) => ({ ...current, open }))}
        projectId={projectId}
      />
      <SaveSymbolDialog open={saveSymbolOpen} onOpenChange={setSaveSymbolOpen} projectId={projectId} />
      <AlertDialog open={Boolean(symbolToDelete)} onOpenChange={(open) => !open && setSymbolToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.symbols.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.symbols.deleteDescription', { name: symbolToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!symbolToDelete) return
                deleteSymbol.mutate(symbolToDelete.id, {
                  onSuccess: () => toast.success(t('designer.symbols.deleted', { name: symbolToDelete.name })),
                  onError: (error) => toast.error(getErrorMessage(error, t('designer.symbols.deleteFailed'))),
                })
                setSymbolToDelete(null)
              }}
            >
              {t('designer.symbols.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DesignerSimulatorProvider>
  )
})
