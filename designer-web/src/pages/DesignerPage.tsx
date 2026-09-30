import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { unstable_usePrompt, useBeforeUnload, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import DesignerCanvas from '@/features/designer/components/DesignerCanvas'
import DesignerAgentPanel from '@/features/designer/components/DesignerAgentPanel'
import DesignerHeader from '@/features/designer/components/DesignerHeader'
import DesignerSidebar, { type PalettePointerDrop } from '@/features/designer/components/DesignerSidebar'
import DesignerProjectSidebar, { type ProjectSidebarTab } from '@/features/designer/components/DesignerProjectSidebar'
import PropertyPanel from '@/features/designer/components/PropertyPanel'
import DesignerRightSidebar from '@/features/designer/components/DesignerRightSidebar'
import WidgetPropertyPanel from '@/features/designer/components/WidgetPropertyPanel'
import { useDesignerStore, DesignerProvider } from '@/features/designer/stores/designer.store'
import { useKeyboardShortcuts } from '@/features/designer/hooks/use-keyboard-shortcuts'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import {
  createWidgetId,
  normalizeWidget,
  type DesignerScreen,
  type DesignerWidget,
  type WidgetCreateInput,
  type WidgetPatch,
} from '@/features/designer/designer.types'
import { boundTagIds, type TagValueSnapshot } from '@/features/designer/binding-values'
import type { SavedScreenDesign } from '@/api/screens.api'
import type { Screen } from '@/features/screens/screen.types'
import { RESOLUTION_OPTIONS } from '@/features/screens/screen-defaults'
import { useScreen, useScreenMutations, type SaveScreenDesignPayload } from '@/features/screens/use-screens'
import { useScreenWidgets } from '@/features/widgets/use-widgets'
import type { Project } from '@/features/projects/project.types'
import { useProject, useProjectMutations } from '@/features/projects/use-projects'
import {
  projectLocalizationKeys,
  useProjectLanguages,
  useProjectTranslations,
} from '@/features/projects/use-project-localization'
import { localizeWidgets, prepareWidgetsForLocaleSave } from '@/utils/project-localization'
import DesignerLayout from '@/layouts/DesignerLayout'
import { useProjectPresence } from '@/features/designer/hooks/use-project-presence'
import { useAuth } from '@/features/auth/use-auth'

const NO_TAG_VALUES: TagValueSnapshot = {}
/** Upper bound for postponing an autosave while a pointer stays down. */
const MAX_GESTURE_SAVE_DEFERRAL_MS = 5_000

export default function DesignerPage() {
  const { t } = useTranslation()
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
      <main className="grid h-full w-full place-items-center bg-slate-100 text-rose-600 dark:bg-slate-950 dark:text-rose-300">
        {requestError instanceof Error ? requestError.message : t('designer.page.loadError')}
      </main>
    )
  if (!initial || initial.screen.id !== screenId)
    return (
      <main className="grid h-full w-full place-items-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-400">
        {t('designer.page.loading')}
      </main>
    )

  return (
    <DesignerProvider key={screenId} initial={initial}>
      <DesignerWorkspace screenId={screenId!} />
    </DesignerProvider>
  )
}

// Autosave writes the screen and widget queries that DesignerPage reads. The
// workspace only needs the screen id, so memo keeps those writes from
// re-rendering the whole editor.
const DesignerWorkspace = memo(function DesignerWorkspace({ screenId }: { screenId: string }) {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()
  const { state, actions } = useDesignerStore()
  const [openCodeAssetId, setOpenCodeAssetId] = useState<string>()
  const [showGrid, setShowGrid] = useState(true)
  const [gridColor, setGridColor] = useState('#94a3b8')
  const [sidebarMode, setSidebarMode] = useState<ProjectSidebarTab>('widgets')
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true)
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)
  const [simulatorEnabled, setSimulatorEnabled] = useState(false)
  const [projectName, setProjectName] = useState<string>()
  const [palettePointerDrop, setPalettePointerDrop] = useState<PalettePointerDrop | null>(null)
  const palettePointerDropIdRef = useRef(0)
  const screen = state.screen
  const projectId = screen?.projectId
  const onlineUsers = useProjectPresence(projectId, currentUser)
  const projectQuery = useProject(projectId)
  const canonicalWidgetsQuery = useScreenWidgets(screenId)
  const languagesQuery = useProjectLanguages(projectId)
  const translationsQuery = useProjectTranslations(projectId)
  const languages = useMemo(() => languagesQuery.data ?? [], [languagesQuery.data])
  const defaultLocale = languages.find((language) => language.isDefault)?.locale
  const [selectedEditingLocale, setEditingLocale] = useState<string>()
  const editingLocale = languages.some((language) => language.locale === selectedEditingLocale)
    ? selectedEditingLocale
    : defaultLocale
  const [localeSwitchPending, setLocaleSwitchPending] = useState(false)
  const localeBaselineRef = useRef<{ locale?: string; widgets: DesignerWidget[] }>({
    locale: editingLocale,
    widgets: state.widgets,
  })
  const previousDefaultLocaleRef = useRef<string | undefined>(undefined)
  const project = projectQuery.data
  const { refetch: refetchProject } = projectQuery
  const { update: updateProject, publish: publishProject } = useProjectMutations()
  const projectRunning = project?.status === 'RUNNING'
  const simulatorActive = simulatorEnabled && !projectRunning
  const widgetClipboardRef = useRef<DesignerWidget[]>([])
  const pasteCountRef = useRef(0)
  const selectedWidgetId = state.selectedIds[0] ?? null
  const selectedWidget = state.widgets.find((widget) => widget.id === selectedWidgetId) ?? null
  const screenTagIds = useMemo(() => boundTagIds(state.widgets), [state.widgets])
  const tagValuesQuery = useTagValues(
    screen?.projectId,
    'live',
    simulatorActive && project?.status === 'STOPPED',
    'designer',
    screenTagIds,
  )
  const tagValues: TagValueSnapshot = simulatorActive ? (tagValuesQuery.data?.values ?? NO_TAG_VALUES) : NO_TAG_VALUES
  // isLoading (no data yet) instead of isFetching, which flips twice per poll
  // and would re-render the whole editor on each flip.
  const simulatorStatus = !simulatorActive
    ? 'idle'
    : tagValuesQuery.isError || Boolean(tagValuesQuery.data?.errors.length)
      ? 'error'
      : tagValuesQuery.isLoading
        ? 'loading'
        : 'connected'
  const { saveDesign, uploadImage } = useScreenMutations()
  const { mutateAsync: saveDesignAsync } = saveDesign

  useEffect(() => {
    const previousDefault = previousDefaultLocaleRef.current
    previousDefaultLocaleRef.current = defaultLocale
    if (!previousDefault || !defaultLocale || previousDefault === defaultLocale) return
    void canonicalWidgetsQuery.refetch().then((result) => {
      if (!result.data) return
      setEditingLocale(defaultLocale)
      localeBaselineRef.current = { locale: defaultLocale, widgets: result.data }
      actions.load(state.screen ? { ...state.screen, designVersion: state.serverVersion } : null, result.data)
    })
  }, [actions, canonicalWidgetsQuery, defaultLocale, state.screen, state.serverVersion])

  useEffect(() => {
    if (!selectedEditingLocale || !defaultLocale) return
    if (languages.some((language) => language.locale === selectedEditingLocale)) return
    void canonicalWidgetsQuery.refetch().then((result) => {
      if (!result.data) return
      setEditingLocale(defaultLocale)
      localeBaselineRef.current = { locale: defaultLocale, widgets: result.data }
      actions.load(state.screen ? { ...state.screen, designVersion: state.serverVersion } : null, result.data)
    })
  }, [
    actions,
    canonicalWidgetsQuery,
    defaultLocale,
    languages,
    selectedEditingLocale,
    state.screen,
    state.serverVersion,
  ])

  useEffect(() => {
    if (!screen?.projectId) return
    let timer: number | undefined
    const sync = () => {
      if (document.visibilityState === 'visible') void refetchProject()
    }
    const start = () => {
      if (timer === undefined) timer = window.setInterval(sync, 5_000)
    }
    const stop = () => {
      if (timer !== undefined) {
        window.clearInterval(timer)
        timer = undefined
      }
    }
    const handleVisibility = () => (document.visibilityState === 'visible' ? start() : stop())
    document.addEventListener('visibilitychange', handleVisibility)
    start()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [refetchProject, screen?.projectId])

  const savePayload = useCallback(
    (nextScreen: DesignerScreen | null, widgets: DesignerWidget[], locale?: string): SaveScreenDesignPayload => {
      const baseline = localeBaselineRef.current.locale === locale ? localeBaselineRef.current.widgets : []
      const widgetsForSave = prepareWidgetsForLocaleSave(widgets, baseline, locale, defaultLocale)
      return {
        editingLocale: locale,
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
        widgets: widgetsForSave.map((widget) => ({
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
      }
    },
    [defaultLocale],
  )

  const handleAgentApplied = useCallback(
    (saved: SavedScreenDesign) => {
      const widgets = saved.widgets.map((widget) =>
        normalizeWidget({
          ...widget,
          screenId,
          bindings: widget.bindings?.map((binding) => ({ ...binding })),
          actions: widget.actions?.map((action) => ({ ...action })),
        }),
      )
      setEditingLocale(defaultLocale)
      localeBaselineRef.current = { locale: defaultLocale, widgets }
      actions.replaceSavedDocument(toDesignerScreen(saved), widgets, saved.designVersion)
    },
    [actions, defaultLocale, screenId],
  )

  const latestDocumentRef = useRef({
    screen: state.screen,
    widgets: state.widgets,
    revision: state.documentRevision,
    locale: editingLocale,
  })
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveInFlightRef = useRef(false)
  const queuedSaveRef = useRef(false)
  const saveErrorNotifiedRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    latestDocumentRef.current = {
      screen: state.screen,
      widgets: state.widgets,
      revision: state.documentRevision,
      locale: editingLocale,
    }
  }, [editingLocale, state.documentRevision, state.screen, state.widgets])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current)
    }
  }, [])

  const persist = useCallback(
    async function persistDocument(
      nextScreen: DesignerScreen | null,
      widgets: DesignerWidget[],
      revision: number,
      locale?: string,
    ) {
      if (saveInFlightRef.current) {
        queuedSaveRef.current = true
        return
      }

      saveInFlightRef.current = true
      actions.markSaving(revision)
      try {
        const saved = await saveDesignAsync({
          id: screenId,
          payload: savePayload(nextScreen, widgets, locale),
        })
        if (!mountedRef.current) return
        localeBaselineRef.current = { locale, widgets }
        actions.markSaved(revision, saved.designVersion)
        if (projectId) {
          void queryClient.invalidateQueries({ queryKey: projectLocalizationKeys.translations(projectId) })
        }
        saveErrorNotifiedRef.current = false
      } catch (requestError) {
        if (!mountedRef.current) return
        const message = requestError instanceof Error ? requestError.message : t('designer.page.autosaveError')
        actions.markSaveError(revision, message)
        if (!saveErrorNotifiedRef.current) {
          toast.error(t('designer.page.autosaveRetry', { message }))
          saveErrorNotifiedRef.current = true
        }
      } finally {
        saveInFlightRef.current = false
        if (mountedRef.current && queuedSaveRef.current) {
          queuedSaveRef.current = false
          const latest = latestDocumentRef.current
          if (latest.revision !== revision) {
            void persistDocument(latest.screen, latest.widgets, latest.revision, latest.locale)
          }
        }
      }
    },
    [actions, projectId, queryClient, saveDesignAsync, savePayload, screenId, t],
  )

  const flushAutosave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current)
      autosaveTimerRef.current = null
    }
    const latest = latestDocumentRef.current
    void persist(latest.screen, latest.widgets, latest.revision, latest.locale)
  }, [persist])

  // Pointers currently down anywhere on the page (drag, resize, pinch, slider…).
  // A save round-trip re-renders the editor several times, which shows up as
  // stutter when it lands in the middle of a touch gesture.
  const activePointersRef = useRef<Set<number> | null>(null)
  useEffect(() => {
    const pointers = new Set<number>()
    activePointersRef.current = pointers
    const add = (event: PointerEvent) => {
      // A new primary pointer means no earlier pointer of its kind is still down,
      // which also drops any id whose pointerup was never delivered.
      if (event.isPrimary) pointers.clear()
      pointers.add(event.pointerId)
    }
    const remove = (event: PointerEvent) => pointers.delete(event.pointerId)
    const clear = () => pointers.clear()
    // Capture phase, so handlers that stop propagation cannot hide the events.
    window.addEventListener('pointerdown', add, true)
    window.addEventListener('pointerup', remove, true)
    window.addEventListener('pointercancel', remove, true)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerdown', add, true)
      window.removeEventListener('pointerup', remove, true)
      window.removeEventListener('pointercancel', remove, true)
      window.removeEventListener('blur', clear)
      activePointersRef.current = null
    }
  }, [])

  useEffect(() => {
    if (state.saveState !== 'dirty' && state.saveState !== 'error') return

    const delay = state.saveState === 'error' ? 5_000 : 800
    const deadline = Date.now() + delay + MAX_GESTURE_SAVE_DEFERRAL_MS
    const attempt = () => {
      // Let the current gesture finish first, but never postpone indefinitely.
      if ((activePointersRef.current?.size ?? 0) > 0 && Date.now() < deadline) {
        autosaveTimerRef.current = setTimeout(attempt, 250)
        return
      }
      autosaveTimerRef.current = null
      flushAutosave()
    }
    autosaveTimerRef.current = setTimeout(attempt, delay)

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current)
        autosaveTimerRef.current = null
      }
    }
  }, [flushAutosave, state.documentRevision, state.saveState])

  const hasUnsavedChanges = state.saveState === 'dirty' || state.saveState === 'error' || state.saveState === 'saving'

  const handleEditingLocaleChange = useCallback(
    async (locale: string) => {
      if (!defaultLocale || locale === editingLocale || hasUnsavedChanges) return
      setLocaleSwitchPending(true)
      try {
        const [widgetsResult, translationsResult] = await Promise.all([
          canonicalWidgetsQuery.refetch(),
          translationsQuery.refetch(),
        ])
        if (!widgetsResult.data || translationsResult.error)
          throw translationsResult.error ?? new Error(t('designer.page.localeLoadError'))
        const localizedWidgets = localizeWidgets(
          widgetsResult.data,
          translationsResult.data ?? [],
          locale,
          defaultLocale,
        )
        setEditingLocale(locale)
        localeBaselineRef.current = { locale, widgets: localizedWidgets }
        actions.load(state.screen ? { ...state.screen, designVersion: state.serverVersion } : null, localizedWidgets)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('designer.page.localeSwitchError'))
      } finally {
        setLocaleSwitchPending(false)
      }
    },
    [
      actions,
      canonicalWidgetsQuery,
      defaultLocale,
      editingLocale,
      hasUnsavedChanges,
      state.screen,
      state.serverVersion,
      t,
      translationsQuery,
    ],
  )
  // The canvas hands this callback to every memoized widget. The handler above
  // changes identity on every render, which would re-render all widget bodies
  // on each store update, poll and save, so widgets get a stable wrapper.
  const editingLocaleChangeRef = useRef(handleEditingLocaleChange)
  useLayoutEffect(() => {
    editingLocaleChangeRef.current = handleEditingLocaleChange
  }, [handleEditingLocaleChange])
  const handleCanvasLocaleChange = useCallback((locale: string) => {
    void editingLocaleChangeRef.current(locale)
  }, [])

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
    message: t('designer.page.leavePrompt'),
  })

  function updateScreen(key: string, value: string | number | boolean) {
    if (!screen) return
    if (key === 'screenName') actions.setScreen({ ...screen, name: String(value) })
    if (key === 'description') actions.setScreen({ ...screen, description: String(value) })
    if (key === 'backgroundColor') actions.setScreen({ ...screen, background: String(value) })
    if (key === 'resolution') {
      const matched = RESOLUTION_OPTIONS.find((opt) => opt.label === String(value))
      if (matched) {
        actions.setScreen({
          ...screen,
          width: matched.width,
          height: matched.height,
          config: { ...(screen.config || {}), resolutionName: matched.label },
        })
      }
    }
    if (key === 'width') {
      const nextW = Math.max(320, Number(value) || 320)
      actions.setScreen({ ...screen, width: nextW })
    }
    if (key === 'height') {
      const nextH = Math.max(240, Number(value) || 240)
      actions.setScreen({ ...screen, height: nextH })
    }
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
    toast.info(t('designer.page.duplicated', { count: toDuplicate.length }))
  }, [actions, screen, state.gridSize, state.selectedIds, state.widgets, t])

  const handleCopy = useCallback(() => {
    const selected = state.widgets.filter((widget) => state.selectedIds.includes(widget.id))
    if (selected.length === 0) return
    widgetClipboardRef.current = selected.map((widget) => structuredClone(widget))
    pasteCountRef.current = 0
    toast.info(t('designer.page.copied', { count: selected.length }))
  }, [state.selectedIds, state.widgets, t])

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
    toast.info(t('designer.page.pasted', { count: pasted.length }))
  }, [actions, screen, state.gridSize, state.widgets, t])

  const handleSelectAll = useCallback(() => {
    if (state.widgets.length > 0) {
      actions.select(state.widgets.map((w) => w.id))
    }
  }, [actions, state.widgets])

  const handleClearSelection = useCallback(() => {
    actions.clearSelection()
  }, [actions])

  const handleToggleSimulator = useCallback(() => {
    if (projectRunning) {
      setSimulatorEnabled(false)
      toast.warning(t('designerHeader.stopProjectForSimulator'))
      return
    }
    setSimulatorEnabled((enabled) => !enabled)
  }, [projectRunning, t])

  const handleToggleProject = useCallback(async () => {
    if (!project) return
    const nextStatus = project.status === 'RUNNING' ? 'STOPPED' : 'RUNNING'
    if (nextStatus === 'RUNNING') setSimulatorEnabled(false)
    try {
      await updateProject.mutateAsync({ id: project.id, payload: { status: nextStatus } })
      toast.success(nextStatus === 'RUNNING' ? t('designerHeader.projectStarted') : t('designerHeader.projectStopped'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'))
    }
  }, [project, t, updateProject])

  const handlePublishProject = useCallback(async () => {
    if (!project) return
    try {
      const published = await publishProject.mutateAsync(project.id)
      toast.success(t('designer.page.published', { version: published.publishedVersion }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('designer.page.publishError'))
    }
  }, [project, publishProject, t])

  const handleProjectLoaded = useCallback((project: { name: string }) => {
    setProjectName(project.name)
  }, [])

  const handleProjectSettingsSaved = useCallback(
    (project: Project) => {
      setProjectName(project.name)
      if (!screen || (screen.width === project.screenWidth && screen.height === project.screenHeight)) return
      actions.setScreen({ ...screen, width: project.screenWidth, height: project.screenHeight })
    },
    [actions, screen],
  )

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
    onSave: flushAutosave,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onZoomReset: handleZoomReset,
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
          onlineUsers={onlineUsers}
          projectName={project?.name ?? projectName}
          projectId={project?.id}
          publishedAt={project?.publishedAt}
          projectStatus={project?.status}
          projectStatusPending={updateProject.isPending}
          canControlProject={project?.accessPermission === 'ADMIN'}
          onToggleProject={handleToggleProject}
          canPublish={project?.accessPermission === 'ADMIN'}
          publishPending={publishProject.isPending}
          publishDisabled={hasUnsavedChanges}
          onPublish={handlePublishProject}
          screenName={screen?.name}
          screenId={screenId}
          zoom={Math.round(state.zoom * 100)}
          onZoomChange={(value) => actions.setZoom(value / 100)}
          saveState={state.saveState}
          simulatorEnabled={simulatorActive}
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
            openCodeAssetId={openCodeAssetId}
            onCloseCodeAsset={() => setOpenCodeAssetId(undefined)}
            tab={sidebarMode}
            onTabChange={setSidebarMode}
            onClose={() => setLeftSidebarOpen(false)}
            tagValues={tagValues}
            onProjectLoaded={handleProjectLoaded}
            onProjectSettingsSaved={handleProjectSettingsSaved}
            localizationWriteDisabled={hasUnsavedChanges}
            designerPanel={
              <DesignerSidebar
                className="w-full border-r-0"
                hideModeTabs
                selectedWidgetId={selectedWidgetId}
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
                widgetCount={state.widgets.length}
                onApplied={handleAgentApplied}
              />
            }
          />
        )}
      </div>

      {!leftSidebarOpen && (
        <button
          type="button"
          onClick={() => setLeftSidebarOpen(true)}
          title={t('designer.sidebar.expandSidebar')}
          aria-label={t('designer.sidebar.expandSidebar')}
          className="absolute left-0 top-3 z-30 flex h-9 w-7 items-center justify-center rounded-r-md border border-l-0 border-slate-300 bg-white/95 text-slate-600 shadow-md transition-all hover:w-8 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#080e1a]/95 dark:text-slate-400 dark:hover:bg-[#112344] dark:hover:text-white"
        >
          <PanelLeftOpen size={16} />
        </button>
      )}

      <DesignerCanvas
        showGrid={showGrid}
        gridColor={gridColor}
        runtime={simulatorActive}
        tagValues={tagValues}
        locale={editingLocale}
        projectLanguages={languages}
        localeSwitchPending={localeSwitchPending || hasUnsavedChanges}
        onLocaleChange={handleCanvasLocaleChange}
        palettePointerDrop={palettePointerDrop}
      />

      {!rightSidebarOpen && (
        <button
          type="button"
          onClick={() => setRightSidebarOpen(true)}
          title={t('designerHeader.toggleRightOpen')}
          aria-label={t('designerHeader.toggleRightOpen')}
          className="absolute right-0 top-3 z-30 flex h-9 w-7 items-center justify-center rounded-l-md border border-r-0 border-slate-300 bg-white/95 text-slate-600 shadow-md transition-all hover:w-8 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-[#080e1a]/95 dark:text-slate-400 dark:hover:bg-[#112344] dark:hover:text-white"
        >
          <PanelRightOpen size={16} />
        </button>
      )}

      <div className={cn('h-full shrink-0 z-20', !rightSidebarOpen && 'hidden')}>
        <DesignerRightSidebar
          onClose={() => setRightSidebarOpen(false)}
          designPanel={
            selectedWidget ? (
              <WidgetPropertyPanel
                onOpenCode={(id) => {
                  setOpenCodeAssetId(id)
                  setSidebarMode('code')
                  setLeftSidebarOpen(true)
                }}
                widget={selectedWidget}
                widgets={state.widgets}
                projectId={screen?.projectId}
                onChange={(patch) =>
                  actions.updateWidget(
                    selectedWidget.id,
                    constrainPopupPatch(selectedWidget, state.widgets, screen, patch),
                  )
                }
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
})

function constrainPopupPatch(
  widget: DesignerWidget,
  widgets: DesignerWidget[],
  screen: DesignerScreen | null | undefined,
  patch: WidgetPatch,
): WidgetPatch {
  if (widget.type.toUpperCase() !== 'POPUP' || !screen) return patch
  const geometryKeys: Array<keyof WidgetPatch> = ['x', 'y', 'width', 'height', 'rotation', 'parentWidgetId']
  if (!geometryKeys.some((key) => key in patch)) return patch
  const parentId = patch.parentWidgetId === undefined ? widget.parentWidgetId : patch.parentWidgetId
  const parent = parentId ? widgets.find((item) => item.id === parentId) : undefined
  const owner = parent
    ? {
        x: Math.max(0, parent.x),
        y: Math.max(0, parent.y),
        width: Math.max(0, Math.min(screen.width, parent.x + parent.width) - Math.max(0, parent.x)),
        height: Math.max(0, Math.min(screen.height, parent.y + parent.height) - Math.max(0, parent.y)),
      }
    : { x: 0, y: 0, width: screen.width, height: screen.height }
  const width = Math.min(Math.max(20, patch.width ?? widget.width), owner.width)
  const height = Math.min(Math.max(20, patch.height ?? widget.height), owner.height)
  const x = Math.max(owner.x, Math.min(patch.x ?? widget.x, owner.x + owner.width - width))
  const y = Math.max(owner.y, Math.min(patch.y ?? widget.y, owner.y + owner.height - height))
  return { ...patch, x, y, width, height, rotation: 0 }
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
    designVersion: screen.designVersion,
  }
}
