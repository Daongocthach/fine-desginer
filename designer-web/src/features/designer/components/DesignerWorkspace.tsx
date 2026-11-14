import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../constants/text-template.constants'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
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
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { PublishProjectDialog } from '@/features/projects/components/PublishProjectDialog'
import type { Project } from '@/features/projects/types'
import { useProjectTags } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import type { SavedScreenDesign } from '@/features/screens/types'
import { DesignerLayout } from '@/layouts/DesignerLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { useMediaQuery } from '@/hooks'
import { cn } from '@/utils/cn'
import {
  LAYOUT_TEMPLATES,
  TEMPLATE_SYMBOL_PREFIX,
  layoutTemplateSize,
  type LayoutTemplateTheme,
} from '../constants/layout-templates.constants'
import { SYMBOL_PALETTE_TYPE, type DesignerPaletteItem } from '../constants/palette.constants'
import { instantiateLinkedSymbol, stripSymbolLinks } from '../utils/linked-symbol.utils'
import { useDeleteProjectSymbol, useProjectSymbols } from '../hooks/useProjectSymbols'
import { SIDEBAR_WIDTH_LIMITS, isWideSidebarTab, useDesignerPreferences } from '../stores/designer-preferences.store'
import { buildLayoutTemplate } from '../utils/layout-templates.utils'
import {
  instantiateSymbol,
  parseSymbolDefinition,
  slotsOf,
  type SymbolDefinition,
  type TemplateSlot,
} from '../utils/symbol.utils'
import { isContainer } from '../utils/widget-arrange.utils'
import { snapValue } from '../utils/precision.utils'
import { DesignerSaveFlushContext } from '../designer-save.context'
import { useDesignerAutosave } from '../hooks/useDesignerAutosave'
import { useAgentLiveChanges } from '../hooks/useAgentLiveChanges'
import { useDesignerCollaboration } from '../hooks/useDesignerCollaboration'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerProject } from '../hooks/useDesignerProject'
import { useDesignerRemoteSync } from '../hooks/useDesignerRemoteSync'
import { useDesignerSimulator } from '../hooks/useDesignerSimulator'
import { useEditingLocale } from '../hooks/useEditingLocale'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { useProjectPresence } from '../hooks/useProjectPresence'
import { selectCollaborationPeers, useCollaborationStore } from '../stores/collaboration.store'
import { getPresenceId } from '../utils/presence-client.utils'
import type { ProjectPresenceUser } from '../types'
import {
  selectPrimarySelectedId,
  selectSaveConflict,
  selectScreen,
  selectWidgetCount,
} from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { toDesignerScreen, toSavedDesignWidgets } from '../utils/design-payload.utils'
import { BulkBindingDialog } from './BulkBindingDialog'
import { DesignerAgentPanel } from './DesignerAgentPanel'
import { DesignerBottomSheet } from './DesignerBottomSheet'
import { DesignerCanvas } from './DesignerCanvas'
import { McpDraftNotice } from './McpDraftNotice'
import { DesignerInspector } from './DesignerInspector'
import { DesignerMobileTabBar, type DesignerMobileTab } from './DesignerMobileTabBar'
import { DesignerHeader } from './DesignerHeader'
import { DesignerProjectSidebar, type ProjectSidebarTab } from './DesignerProjectSidebar'
import type { RightSidebarTab } from '../types'
import { ProjectNavBar } from './sidebar/ProjectNavBar'
import { extractImageFiles, uploadAndCreateImageWidgets } from '../utils/designer-image.utils'
import { DesignerRightSidebar } from './DesignerRightSidebar'
import { DesignerSidebar, type PalettePointerDrop } from './DesignerSidebar'
import { DesignerSimulatorProvider } from './DesignerSimulatorProvider'
import { SaveSymbolDialog } from './SaveSymbolDialog'
import { ShortcutsDialog } from './ShortcutsDialog'
import { SidebarResizer } from './SidebarResizer'
import { formatShortcut } from '../utils/shortcut.utils'
import { ProjectTemplatesTab } from './sidebar/ProjectTemplatesTab'
import { TagArrayDialog } from './TagArrayDialog'
import { TemplateBindingDialog, type TemplateBindingRequest } from './TemplateBindingDialog'
import { IconPickerDialog } from './IconPickerDialog'
import { iconSetOf, type IconSet } from '@/features/widgets/utils/scada-symbols.utils'
import { pipeInsertDefaults } from '@/features/widgets/utils/flex-pipe.utils'
import { dialInsertDefaults } from '@/features/widgets/utils/scada-dial.utils'
import { scadaInsertDefaults } from '@/features/widgets/utils/scada-defaults.utils'

/**
 * Below Tailwind's `md` (matches the `max-md:` classes on the sidebars): the
 * sidebars open as a bottom sheet, picked from a tab bar under the canvas.
 */
const PHONE_LAYOUT_QUERY = '(max-width: 767px)'

/** Project sidebar tabs reached from the phone "Insert" tab. */
const INSERT_SIDEBAR_TABS: readonly ProjectSidebarTab[] = ['widgets', 'components', 'templates']

/** Tab on the screen edge that reopens a collapsed sidebar. */
const EDGE_TOGGLE_CLASS_NAME =
  'absolute top-1 z-40 h-9 w-7 rounded-none border border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground'

/**
 * Holds a sidebar: a resizable column beside the canvas, or on phones the
 * bottom sheet. Closed sidebars stay mounted so they keep their state.
 */
function SidebarFrame({
  phone,
  open,
  width,
  className,
  sheetLabel,
  sheetToolbar,
  sheetExpanded,
  onSheetExpandedChange,
  onClose,
  children,
}: {
  phone: boolean
  open: boolean
  width: number
  className?: string
  sheetLabel: string
  sheetToolbar?: ReactNode
  sheetExpanded: boolean
  onSheetExpandedChange: (expanded: boolean) => void
  onClose: () => void
  children: ReactNode
}) {
  if (phone)
    return (
      <DesignerBottomSheet
        open={open}
        expanded={sheetExpanded}
        onExpandedChange={onSheetExpandedChange}
        onClose={onClose}
        label={sheetLabel}
        toolbar={sheetToolbar}
      >
        {children}
      </DesignerBottomSheet>
    )
  return (
    <div className={cn('relative h-full shrink-0', className, !open && 'hidden')} style={{ width }}>
      {children}
    </div>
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
  const [zoomTarget, setZoomTarget] = useState<{ id: number; widgetIds: readonly string[] } | null>(null)
  const zoomTargetIdRef = useRef(0)

  /** Zooms the canvas so that the widget(s) fit in view, centred. */
  const handleZoomToWidget = useCallback((widgetIds: string | readonly string[]) => {
    zoomTargetIdRef.current += 1
    setZoomTarget({ id: zoomTargetIdRef.current, widgetIds: typeof widgetIds === 'string' ? [widgetIds] : widgetIds })
  }, [])

  // `?select=<widgetId>[,<widgetId>...]` (e.g. a code usage or "where used" of a tag) selects those widgets once loaded.
  const [searchParams, setSearchParams] = useSearchParams()
  const selectRequest = searchParams.get('select')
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
  const leftSidebarOpen = useDesignerPreferences((prefs) => prefs.leftSidebarOpen)
  const rightSidebarOpen = useDesignerPreferences((prefs) => prefs.rightSidebarOpen)
  // Data-heavy tabs (tags, database, code…) remember their own, wider panel width.
  const leftWidthKey = useDesignerPreferences((prefs) =>
    isWideSidebarTab(prefs.leftSidebarTab) ? 'leftWidePanelWidth' : 'leftPanelWidth',
  )
  const leftWidthLimits = SIDEBAR_WIDTH_LIMITS[leftWidthKey === 'leftWidePanelWidth' ? 'leftWide' : 'left']
  const leftPanelWidth = useDesignerPreferences((prefs) => prefs[leftWidthKey])
  const rightSidebarWidth = useDesignerPreferences((prefs) => prefs.rightSidebarWidth)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const setShowGrid = useCallback((value: boolean) => setPreference('showGrid', value), [setPreference])
  const setGridColor = useCallback((value: string) => setPreference('gridColor', value), [setPreference])
  // Phone widths: the sidebars share one bottom sheet, so only one is open at a time.
  const phoneLayout = useMediaQuery(PHONE_LAYOUT_QUERY)
  const setLeftSidebarOpen = useCallback(
    (value: boolean | ((open: boolean) => boolean)) => {
      const open = typeof value === 'function' ? value(useDesignerPreferences.getState().leftSidebarOpen) : value
      setPreference('leftSidebarOpen', open)
      if (open && phoneLayout) setPreference('rightSidebarOpen', false)
    },
    [phoneLayout, setPreference],
  )
  const setRightSidebarOpen = useCallback(
    (value: boolean | ((open: boolean) => boolean)) => {
      const open = typeof value === 'function' ? value(useDesignerPreferences.getState().rightSidebarOpen) : value
      setPreference('rightSidebarOpen', open)
      if (open && phoneLayout) setPreference('leftSidebarOpen', false)
    },
    [phoneLayout, setPreference],
  )
  useEffect(() => {
    if (phoneLayout && useDesignerPreferences.getState().leftSidebarOpen) setPreference('rightSidebarOpen', false)
  }, [phoneLayout, setPreference])
  useEffect(() => {
    const handleFocusTemplate = () => {
      setRightSidebarOpen(true)
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, handleFocusTemplate)
    window.addEventListener(FOCUS_CHART_SERIES_EVENT, handleFocusTemplate)
    return () => {
      window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, handleFocusTemplate)
      window.removeEventListener(FOCUS_CHART_SERIES_EVENT, handleFocusTemplate)
    }
  }, [setRightSidebarOpen])
  const sidebarMode = useDesignerPreferences((prefs) => prefs.leftSidebarTab)
  const setSidebarMode = useCallback((tab: ProjectSidebarTab) => setPreference('leftSidebarTab', tab), [setPreference])
  const [rightSidebarTab, setRightSidebarTab] = useState<RightSidebarTab>('design')
  const [sheetExpanded, setSheetExpanded] = useState(false)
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
  // Template waiting for its tags (binding dialog); `place` inserts it with the chosen tags.
  const [pendingInsert, setPendingInsert] = useState<
    (TemplateBindingRequest & { place: (slotTags: Record<string, string>) => void }) | null
  >(null)
  const [iconPicker, setIconPicker] = useState<{ open: boolean; source: IconSet }>({ open: false, source: 'lucide' })
  const [projectName, setProjectName] = useState<string>()
  const [palettePointerDrop, setPalettePointerDrop] = useState<PalettePointerDrop | null>(null)
  const palettePointerDropIdRef = useRef(0)
  const handledPaletteDropRef = useRef(0)
  // Phones: a widget inserted from the sheet lands under it, so the sheet gets out of the way.
  useEffect(() => {
    if (!palettePointerDrop || handledPaletteDropRef.current === palettePointerDrop.id) return
    handledPaletteDropRef.current = palettePointerDrop.id
    if (phoneLayout) setPreference('leftSidebarOpen', false)
  }, [palettePointerDrop, phoneLayout, setPreference])
  const onlineUsers = useProjectPresence(projectId, currentUser)
  const collabPeers = useCollaborationStore(selectCollaborationPeers)

  const activeOnlineUsers = useMemo(() => {
    const map = new Map<string, ProjectPresenceUser>()

    if (currentUser) {
      map.set(currentUser.id, {
        presenceId: getPresenceId(currentUser.id),
        id: currentUser.id,
        username: currentUser.username,
        displayName: currentUser.displayName,
        role: currentUser.role,
      })
    }

    for (const u of onlineUsers) {
      map.set(u.id, {
        ...u,
        role: u.role || (u.id === currentUser?.id ? currentUser?.role : undefined),
      })
    }

    for (const peer of Object.values(collabPeers)) {
      const existing = map.get(peer.userId)
      if (existing) {
        if (!existing.role && peer.role) {
          existing.role = peer.role
        }
      } else {
        map.set(peer.userId, {
          presenceId: peer.peerId,
          id: peer.userId,
          username: peer.username,
          displayName: peer.displayName,
          role: peer.role,
        })
      }
    }

    return Array.from(map.values())
  }, [currentUser, onlineUsers, collabPeers])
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
  const saveConflict = useDesignerStore(selectSaveConflict)
  // The screen was saved elsewhere since this copy was loaded: saving stays
  // stopped until the user loads the latest design (dropping local edits).
  useEffect(() => {
    if (!saveConflict) return
    const toastId = `design-conflict-${screenId}`
    toast.error(t('designer.page.designConflict'), {
      id: toastId,
      description: t('designer.page.designConflictHint'),
      duration: Number.POSITIVE_INFINITY,
      action: {
        label: t('designer.page.designConflictReload'),
        onClick: () => {
          void reloadLatest({ force: true })
        },
      },
    })
    return () => {
      toast.dismiss(toastId)
    }
  }, [reloadLatest, saveConflict, screenId, t])
  const commands = useDesignerCommands()
  const tagsQuery = useProjectTags(projectId)
  const symbolsQuery = useProjectSymbols(projectId)
  const deleteSymbol = useDeleteProjectSymbol(projectId)
  const symbols = useMemo(
    () =>
      (symbolsQuery.data ?? []).flatMap((symbol) => {
        const definition = stripSymbolLinks(parseSymbolDefinition(symbol.definition))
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
  /**
   * Inserts a template right away when it has no tag slots (or the project no
   * tags); otherwise asks for its tags first (`TemplateBindingDialog`).
   */
  const requestInsert = useCallback(
    (name: string, slots: TemplateSlot[], slotPrefix: string, place: (slotTags: Record<string, string>) => void) => {
      if (slots.length === 0 || !tagsQuery.data?.length) {
        place({})
        return
      }
      setPendingInsert({ name, slots, slotPrefix, place })
    },
    [tagsQuery.data],
  )

  const insertTemplate = useCallback(
    (key: string, theme: LayoutTemplateTheme = 'dark', dropAt?: { x: number; y: number }) => {
      const template = LAYOUT_TEMPLATES.find((item) => item.key === key)
      const state = store.getState()
      if (!template || !state.screen) return
      const { screen } = state
      const size = layoutTemplateSize(template.key, screen)
      const definition = buildLayoutTemplate(template.key, t, size, theme)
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
      const place = (slotTags: Record<string, string>) => {
        const current = store.getState()
        const baseZ = Math.max(0, ...current.widgets.map((widget) => widget.zIndex)) + 1
        const created = instantiateSymbol(definition, origin, screen.id, baseZ, {
          parentWidgetId: parent?.id ?? null,
          slotTags,
        })
        current.actions.applyChanges({
          add: created,
          select: created
            .filter((widget) => widget.parentWidgetId === (parent?.id ?? null))
            .flatMap((widget) => (widget.id ? [widget.id] : [])),
        })
      }
      requestInsert(t(`designer.templates.items.${template.key}.name`), definition.slots ?? [], '', place)
    },
    [requestInsert, store, t],
  )

  const openBulkBinding = useCallback(() => setBulkBindingOpen(true), [])
  const openTagArray = useCallback(() => setTagArray({ open: true, template: null }), [])
  const openSaveSymbol = useCallback(() => setSaveSymbolOpen(true), [])
  const openShortcuts = useCallback(() => setShortcutsOpen(true), [])

  /** Inserts a saved component centered on `at` (screen pixels). */
  const insertSymbol = useCallback(
    (symbolId: string, at: { x: number; y: number }) => {
      if (symbolId.startsWith(TEMPLATE_SYMBOL_PREFIX)) {
        const [key, theme] = symbolId.slice(TEMPLATE_SYMBOL_PREFIX.length).split(':')
        insertTemplate(key, theme === 'light' ? 'light' : 'dark', at)
        return
      }
      const entry = symbols.find((item) => item.symbol.id === symbolId)
      const state = store.getState()
      if (!entry || !state.screen) return
      const { definition } = entry
      const x = Math.max(0, Math.min(state.screen.width - definition.width, at.x - definition.width / 2))
      const y = Math.max(0, Math.min(state.screen.height - definition.height, at.y - definition.height / 2))
      const snap = (value: number) => snapValue(value, state.snapToGrid, state.gridSize)
      const screenId = state.screen.id
      const place = (slotTags: Record<string, string>) => {
        const current = store.getState()
        const baseZ = Math.max(0, ...current.widgets.map((widget) => widget.zIndex)) + 1
        // Copies stay linked to their component (see `linked-symbol.utils`).
        const created = instantiateLinkedSymbol(
          definition,
          { x: snap(x), y: snap(y) },
          screenId,
          baseZ,
          { slotTags },
          { symbolId: entry.symbol.id, revision: entry.symbol.revision },
        )
        current.actions.applyChanges({
          add: created,
          select: created
            .filter((widget) => !widget.parentWidgetId)
            .flatMap((widget) => (widget.id ? [widget.id] : [])),
        })
      }
      const { slots, slotPrefix } = slotsOf(definition, tagsQuery.data ?? [])
      requestInsert(entry.symbol.name, slots, slotPrefix, place)
    },
    [insertTemplate, requestInsert, store, symbols, tagsQuery.data],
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

  const handlePaste = useCallback(
    (event?: ClipboardEvent) => {
      if (event?.clipboardData) {
        const imageFiles = extractImageFiles(event.clipboardData)
        if (imageFiles.length > 0) {
          event.preventDefault()
          const { screen: currentScreen, widgets, snapToGrid, gridSize } = store.getState()
          if (!currentScreen) return
          void uploadAndCreateImageWidgets({
            files: imageFiles,
            screenId: currentScreen.id,
            screenWidth: currentScreen.width,
            screenHeight: currentScreen.height,
            widgets,
            snapToGrid,
            gridSize,
            actions,
            t,
          })
          return
        }
      }
      event?.preventDefault()
      // Widgets copied in another browser arrive as text; otherwise the last copy is used.
      void commands.paste(event?.clipboardData?.getData('text/plain'))
    },
    [actions, commands, store, t],
  )

  useKeyboardShortcuts({
    onUndo: commands.undo,
    onRedo: commands.redo,
    onSave: flush,
    onZoomIn: commands.zoomIn,
    onZoomOut: commands.zoomOut,
    onZoomReset: commands.zoomReset,
    onAdjustFontSize: commands.adjustFontSize,
    onDuplicate: commands.duplicate,
    onCopy: commands.copy,
    onPaste: handlePaste,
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

  const openCodeAsset = useCallback(
    (id?: string) => {
      setOpenCodeAssetId(id)
      setSidebarMode('code')
      setLeftSidebarOpen(true)
    },
    [setLeftSidebarOpen, setSidebarMode],
  )

  const showSidebarTab = useCallback(
    (tab: ProjectSidebarTab) => {
      setSidebarMode(tab)
      setLeftSidebarOpen(true)
    },
    [setLeftSidebarOpen, setSidebarMode],
  )

  /** Header navigation opens the sidebar; selecting its active tab closes it again. */
  const selectProjectNav = (id: ProjectSidebarTab) => {
    const active = sidebarMode === id || (id === 'widgets' && sidebarMode === 'components')
    if (leftSidebarOpen && active) {
      setLeftSidebarOpen(false)
      return
    }
    if (!active) setSidebarMode(id)
    setLeftSidebarOpen(true)
  }

  const activeMobileTab: DesignerMobileTab | null = leftSidebarOpen
    ? sidebarMode === 'screens'
      ? 'screens'
      : INSERT_SIDEBAR_TABS.includes(sidebarMode)
        ? 'insert'
        : 'more'
    : rightSidebarOpen
      ? rightSidebarTab === 'layers'
        ? 'layers'
        : 'properties'
      : null

  const selectMobileTab = (tab: Exclude<DesignerMobileTab, 'more'>) => {
    if (tab === activeMobileTab) {
      if (tab === 'properties' || tab === 'layers') setRightSidebarOpen(false)
      else setLeftSidebarOpen(false)
      return
    }
    if (tab === 'screens' || tab === 'insert') {
      if (tab === 'screens') setSidebarMode('screens')
      else if (!INSERT_SIDEBAR_TABS.includes(sidebarMode)) setSidebarMode('widgets')
      setLeftSidebarOpen(true)
      return
    }
    if (tab === 'layers') setRightSidebarTab('layers')
    else if (rightSidebarTab === 'layers') setRightSidebarTab('design')
    setRightSidebarOpen(true)
  }

  const openProjectSettings = useCallback(() => {
    setSidebarMode('settings')
    setLeftSidebarOpen(true)
  }, [setLeftSidebarOpen, setSidebarMode])

  return (
    <DesignerSaveFlushContext.Provider value={flush}>
      <DesignerSimulatorProvider
        projectId={projectId}
        active={simulator.active}
        projectStopped={project?.status === 'STOPPED'}
      >
        <DesignerLayout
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
              screenName={screen?.name}
              screenId={screenId}
              saveState={project?.accessPermission === 'VIEW' ? 'readOnly' : saveConflict ? 'conflict' : saveState}
              simulatorEnabled={simulator.active}
              onToggleSimulator={simulator.toggle}
              onBeforePreview={flush}
              navigation={
                screen?.projectId &&
                !phoneLayout && (
                  <ProjectNavBar
                    isItemActive={(id) =>
                      leftSidebarOpen && (sidebarMode === id || (id === 'widgets' && sidebarMode === 'components'))
                    }
                    onSelect={selectProjectNav}
                  />
                )
              }
            />
          }
          footer={
            phoneLayout &&
            screen?.projectId && (
              <DesignerMobileTabBar
                active={activeMobileTab}
                hasSelection={Boolean(primarySelectedId)}
                onSelect={selectMobileTab}
                onSelectMore={selectProjectNav}
              />
            )
          }
        >
          <SidebarFrame
            phone={phoneLayout}
            open={leftSidebarOpen}
            width={leftPanelWidth}
            // Above the canvas rulers (z-30, later in the DOM), which would otherwise cover the collapse tab.
            className="z-40"
            sheetLabel={t(
              `designer.mobile.tabs.${activeMobileTab === 'screens' || activeMobileTab === 'insert' ? activeMobileTab : 'more'}`,
            )}
            sheetExpanded={sheetExpanded}
            onSheetExpandedChange={setSheetExpanded}
            onClose={() => setLeftSidebarOpen(false)}
            sheetToolbar={
              activeMobileTab === 'insert' && (
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={sidebarMode === 'templates' ? 'templates' : 'widgets'}
                  onValueChange={(value) => value && setSidebarMode(value as 'widgets' | 'templates')}
                >
                  {(['widgets', 'templates'] as const).map((id) => (
                    <ToggleGroupItem
                      key={id}
                      value={id}
                      className="px-3 data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
                    >
                      {t(`designer.sidebar.menu.${id}`)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )
            }
          >
            {screen?.projectId && (
              <DesignerProjectSidebar
                projectId={screen.projectId}
                screenId={screenId}
                openCodeAssetId={openCodeAssetId}
                onCloseCodeAsset={() => setOpenCodeAssetId(undefined)}
                tab={sidebarMode}
                onShowTab={showSidebarTab}
                onClose={() => setLeftSidebarOpen(false)}
                onProjectLoaded={handleProjectLoaded}
                onProjectSettingsSaved={handleProjectSettingsSaved}
                localizationWriteDisabled={hasUnsavedChanges}
                translatedEditingLanguage={
                  languages.find((language) => language.locale === editingLocale && !language.isDefault)?.displayName
                }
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
                    symbolItems={symbolItems}
                    onSymbolAction={handleSymbolAction}
                    onWidgetClick={(item) => {
                      if (item.type.toUpperCase() === 'ICON') {
                        setIconPicker({ open: true, source: iconSetOf(item.defaultConfig ?? {}) })
                        return
                      }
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
          </SidebarFrame>

          {leftSidebarOpen && !phoneLayout && (
            <SidebarResizer
              side="left"
              width={leftPanelWidth}
              min={leftWidthLimits.min}
              max={leftWidthLimits.max}
              label={t('designer.tools.resizeLeftSidebar')}
              onResize={(width) => setPreference(leftWidthKey, width)}
            />
          )}
          {!leftSidebarOpen && !phoneLayout && (
            <SimpleTooltip content={t('designer.sidebar.expandSidebar')}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setLeftSidebarOpen(true)}
                aria-label={t('designer.sidebar.expandSidebar')}
                className={cn(EDGE_TOGGLE_CLASS_NAME, 'left-0 rounded-r-md border-l-0')}
              >
                <PanelLeftOpen size={16} />
              </Button>
            </SimpleTooltip>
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
            commands={commands}
            tags={tagsQuery.data}
            onBulkBinding={openBulkBinding}
            onRepeatForTags={openTagArray}
            onSaveComponent={projectId ? openSaveSymbol : undefined}
            onShowShortcuts={openShortcuts}
            onSymbolInsert={insertSymbol}
          />

          {!rightSidebarOpen && !phoneLayout && (
            <SimpleTooltip content={`${t('designerHeader.toggleRightOpen')} (${formatShortcut(['mod', '\\'])})`}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setRightSidebarOpen(true)}
                aria-label={t('designerHeader.toggleRightOpen')}
                className={cn(EDGE_TOGGLE_CLASS_NAME, 'right-0 rounded-l-md border-r-0')}
              >
                <PanelRightOpen size={16} />
              </Button>
            </SimpleTooltip>
          )}

          {rightSidebarOpen && !phoneLayout && (
            <SidebarResizer
              side="right"
              width={rightSidebarWidth}
              min={SIDEBAR_WIDTH_LIMITS.right.min}
              max={SIDEBAR_WIDTH_LIMITS.right.max}
              label={t('designer.tools.resizeRightSidebar')}
              onResize={(width) => setPreference('rightSidebarWidth', width)}
            />
          )}
          <SidebarFrame
            phone={phoneLayout}
            open={rightSidebarOpen}
            width={rightSidebarWidth}
            className="z-30"
            sheetLabel={t('designer.mobile.tabs.properties')}
            sheetExpanded={sheetExpanded}
            onSheetExpandedChange={setSheetExpanded}
            onClose={() => setRightSidebarOpen(false)}
          >
            <DesignerRightSidebar
              tab={rightSidebarTab}
              onTabChange={setRightSidebarTab}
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
                  onRepeatForTags={openTagArray}
                  onSaveComponent={openSaveSymbol}
                  onOpenProjectSettings={openProjectSettings}
                />
              )}
            />
          </SidebarFrame>
        </DesignerLayout>
        <McpDraftNotice screenId={screenId} onApplied={handleAgentApplied} />
        <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        <PublishProjectDialog project={publishOpen ? (project ?? null) : null} onClose={closePublish} />
        <BulkBindingDialog open={bulkBindingOpen} onOpenChange={setBulkBindingOpen} projectId={projectId} />
        <TagArrayDialog
          open={tagArray.open}
          template={tagArray.template}
          onOpenChange={(open) => setTagArray((current) => ({ ...current, open }))}
          projectId={projectId}
        />
        <SaveSymbolDialog open={saveSymbolOpen} onOpenChange={setSaveSymbolOpen} projectId={projectId} />
        <TemplateBindingDialog
          request={pendingInsert}
          tags={tagsQuery.data ?? []}
          onCancel={() => setPendingInsert(null)}
          onConfirm={(slotTags) => {
            if (!pendingInsert) return
            pendingInsert.place(slotTags ?? {})
            setPendingInsert(null)
            if (slotTags)
              toast.success(
                t('designer.templateBinding.inserted', { count: Object.values(slotTags).filter(Boolean).length }),
              )
          }}
        />
        <IconPickerDialog
          open={iconPicker.open}
          source={iconPicker.source}
          onOpenChange={(open) => setIconPicker((current) => ({ ...current, open }))}
          onSelect={(selection) => {
            palettePointerDropIdRef.current += 1
            const item =
              selection.iconSet === 'gauge'
                ? {
                    type: 'ICON',
                    label: t('designer.palette.items.SCADA_ICONS'),
                    defaultSize: dialInsertDefaults(selection.style).size,
                    defaultConfig: dialInsertDefaults(selection.style).config,
                  }
                : selection.iconSet === 'pipe'
                  ? {
                      type: 'ICON',
                      label: t('designer.palette.items.PIPE_ICONS'),
                      defaultSize: pipeInsertDefaults(selection.shape).size,
                      defaultConfig: pipeInsertDefaults(selection.shape, selection.config).config,
                    }
                  : selection.iconSet === 'scada'
                    ? {
                        type: 'ICON',
                        label: t('designer.palette.items.SCADA_ICONS'),
                        defaultSize: scadaInsertDefaults(selection.symbol).size,
                        defaultConfig: scadaInsertDefaults(selection.symbol).config,
                      }
                    : {
                        type: 'ICON',
                        label: t('designer.palette.items.LUCIDE_ICONS'),
                        defaultSize: {
                          width: Math.max(selection.config.size, 48),
                          height: Math.max(selection.config.size, 48),
                        },
                        defaultConfig: { iconSet: 'lucide', icon: selection.icon, ...selection.config },
                      }
            setPalettePointerDrop({ id: palettePointerDropIdRef.current, item })
          }}
        />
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
    </DesignerSaveFlushContext.Provider>
  )
})
