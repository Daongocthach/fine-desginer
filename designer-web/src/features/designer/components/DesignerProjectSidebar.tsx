import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PanelLeftClose } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { Project } from '@/features/projects/types'
import type { GlossaryFocusRequest } from '@/features/projects/components/localization/GlossaryPanel'
import { ProjectLocalizationPanel } from '@/features/projects/components/localization/ProjectLocalizationPanel'
import { useProject } from '@/features/projects/hooks'
import { ProjectRuntimeAccessPanel } from '@/features/runtime/components/ProjectRuntimeAccessPanel'
import { ScreenFormDialog } from '@/features/screens/components/ScreenFormDialog'
import type { Screen, ScreenPayload } from '@/features/screens/types'
import { useCreateScreen, useProjectScreens, useUpdateScreen } from '@/features/screens/hooks'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { readProjectPanelIntent } from '../utils/project-nav.utils'
import {
  INSERT_GLOSSARY_TOKEN_EVENT,
  OPEN_GLOSSARY_TERM_EVENT,
  type GlossaryTokenRequest,
} from '../constants/text-template.constants'
import { selectSelectedIds } from '../stores/designer.selectors'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { glossaryAttachPatch } from '../utils/glossary-token.utils'

import { ProjectScreensTab } from './sidebar/ProjectScreensTab'
import { ProjectCommunicationTab } from './sidebar/ProjectCommunicationTab'
import { DatabaseConnectionsSidebarPanel } from '@/features/database-connections/components/DatabaseConnectionsSidebarPanel'
import { ProjectDataTab } from './sidebar/ProjectDataTab'
import { TagWatchPanel } from './sidebar/TagWatchPanel'
import { ProjectCodeTab } from './sidebar/ProjectCodeTab'
import { ProjectAlarmsTab } from './sidebar/ProjectAlarmsTab'
import { ProjectSettingsTab } from './sidebar/ProjectSettingsTab'

import type { ProjectSidebarTab } from '../types/designer.types'

export type { ProjectSidebarTab }

/** Project dialogs the header navigation can open; `id` makes each click a new request. */
export interface ProjectDialogRequest {
  id: number
  dialog: 'tags' | 'languages' | 'access'
}

export interface DesignerProjectSidebarProps {
  openCodeAssetId?: string
  onCloseCodeAsset?: () => void
  projectId: string
  screenId: string
  tab: ProjectSidebarTab
  dialogRequest?: ProjectDialogRequest | null
  onClose: () => void
  designerPanel: ReactNode
  /** Layout template gallery (see `ProjectTemplatesTab`). */
  templatesPanel?: ReactNode
  agentPanel: ReactNode
  onProjectLoaded?: (project: Project) => void
  onProjectSettingsSaved?: (project: Project) => void
  localizationWriteDisabled?: boolean
  /** Display name of the canvas design language when it is not the project default. */
  translatedEditingLanguage?: string
}

export function DesignerProjectSidebar({
  projectId,
  openCodeAssetId,
  onCloseCodeAsset,
  screenId,
  tab,
  dialogRequest,
  onClose,
  designerPanel,
  templatesPanel,
  agentPanel,
  onProjectLoaded,
  onProjectSettingsSaved,
  localizationWriteDisabled = false,
  translatedEditingLanguage,
}: DesignerProjectSidebarProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const projectQuery = useProject(projectId)
  const screensQuery = useProjectScreens(projectId)
  const createScreen = useCreateScreen()
  const updateScreen = useUpdateScreen()
  const project = projectQuery.data ?? null
  const screens = screensQuery.data ?? []
  const [editing, setEditing] = useState<Screen | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [localizationOpen, setLocalizationOpen] = useState(false)
  const [dataManagerOpen, setDataManagerOpen] = useState(false)
  const [accessOpen, setAccessOpen] = useState(false)
  const localizationCloseGuardRef = useRef(true)
  const [glossaryFocus, setGlossaryFocus] = useState<GlossaryFocusRequest | null>(null)
  const designerStore = useDesignerStoreApi()
  const designerActions = useDesignerActions()
  const selectedIds = useDesignerStore(selectSelectedIds)
  const documentLocked = useDesignerStore((state) => state.documentLocked)

  // A link can ask for a panel through route state: open it once per navigation, then clear the state.
  const panelIntent = readProjectPanelIntent(location.state)
  const [handledIntentKey, setHandledIntentKey] = useState<string | null>(null)
  if (panelIntent && handledIntentKey !== location.key) {
    setHandledIntentKey(location.key)
    if (panelIntent === 'tags') setDataManagerOpen(true)
    else if (panelIntent === 'languages') setLocalizationOpen(true)
    else if (panelIntent === 'access') setAccessOpen(true)
  }

  // The header navigation asks for a dialog the same way: open it once per request.
  const [handledDialogRequestId, setHandledDialogRequestId] = useState<number | null>(null)
  if (dialogRequest && handledDialogRequestId !== dialogRequest.id) {
    setHandledDialogRequestId(dialogRequest.id)
    if (dialogRequest.dialog === 'tags') setDataManagerOpen(true)
    else if (dialogRequest.dialog === 'languages') setLocalizationOpen(true)
    else setAccessOpen(true)
  }

  useEffect(() => {
    if (!readProjectPanelIntent(location.state)) return
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    })
  }, [location, navigate])

  const setLocalizationDialogOpen = (open: boolean) => {
    if (!open && !localizationCloseGuardRef.current) {
      toast.info(t('designer.sidebar.waitForTranslationsAutosave'))
      return
    }
    setLocalizationOpen(open)
    if (!open) setGlossaryFocus(null)
  }

  // A `{t.key}` clicked in a widget text opens the glossary at that term.
  useEffect(() => {
    let lastId = 0
    const openTerm = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key
      if (!key) return
      lastId += 1
      setGlossaryFocus({ id: lastId, key })
      setLocalizationOpen(true)
    }
    window.addEventListener(OPEN_GLOSSARY_TERM_EVENT, openTerm)
    return () => window.removeEventListener(OPEN_GLOSSARY_TERM_EVENT, openTerm)
  }, [])

  const attachDisabledReason = documentLocked
    ? t('designer.sidebar.glossaryAttachLocked')
    : selectedIds.length !== 1
      ? t('designer.sidebar.glossaryAttachSelectOne')
      : undefined

  /** Writes `{t.key}` into the selected widget: the open template editor inserts at its caret, other widgets get it in their text. */
  const attachGlossaryKey = (key: string, texts: Record<string, string>) => {
    const widget = designerStore.getState().widgets.find((item) => item.id === selectedIds[0])
    if (!widget || attachDisabledReason) return
    const token = `{t.${key}}`
    const request = new CustomEvent<GlossaryTokenRequest>(INSERT_GLOSSARY_TOKEN_EVENT, {
      detail: { widgetId: widget.id, key, texts },
      cancelable: true,
    })
    const insertedByEditor = !window.dispatchEvent(request)
    if (!insertedByEditor) {
      const result = glossaryAttachPatch(widget, key, texts)
      if ('reason' in result) {
        toast.info(t(`designer.sidebar.glossaryAttachFailed.${result.reason}`, { token }))
        return
      }
      designerActions.endHistoryGroup()
      designerActions.updateWidgetConfig(widget.id, result.patch)
    }
    toast.success(t('designer.sidebar.glossaryAttached', { token, widget: widget.name || widget.type }))
    if (translatedEditingLanguage)
      toast.warning(t('designer.sidebar.glossaryAttachedTranslation', { language: translatedEditingLanguage }))
  }

  useEffect(() => {
    if (project) onProjectLoaded?.(project)
  }, [onProjectLoaded, project])

  const saveScreen = async (payload: ScreenPayload, id?: string) => {
    const saved = id ? await updateScreen.mutateAsync({ id, payload }) : await createScreen.mutateAsync(payload)
    setModalOpen(false)
    navigate(paths.designer(saved.id))
  }

  const handleOpenCreateModal = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const handleOpenEditModal = (screen: Screen) => {
    setEditing(screen)
    setModalOpen(true)
  }

  return (
    <aside
      className={cn(
        'relative flex h-full w-full shrink-0 border-r border-border bg-background text-xs text-foreground shadow-xs',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onClose}
        className="absolute left-full top-1 z-30 h-9 w-7 max-md:hidden rounded-none rounded-r-md border border-l-0 border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground"
        aria-label={t('designer.sidebar.collapseSidebar')}
        title={t('designer.sidebar.collapseSidebar')}
      >
        <PanelLeftClose size={15} />
      </Button>

      {/* Tab Content Panel */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-hidden">
          <div className={cn('h-full', tab !== 'agent' && 'hidden')} aria-hidden={tab !== 'agent'}>
            {agentPanel}
          </div>
          {tab !== 'agent' &&
            (tab === 'widgets' || tab === 'components' ? (
              designerPanel
            ) : tab === 'templates' ? (
              templatesPanel
            ) : tab === 'screens' ? (
              <ProjectScreensTab
                projectId={projectId}
                currentScreenId={screenId}
                screens={screens}
                onRefresh={async () => {
                  await screensQuery.refetch()
                }}
                onOpenCreateModal={handleOpenCreateModal}
                onOpenEditModal={handleOpenEditModal}
              />
            ) : tab === 'communication' ? (
              <ProjectCommunicationTab projectId={projectId} />
            ) : tab === 'database' ? (
              <DatabaseConnectionsSidebarPanel
                projectId={projectId}
                canManage={project?.accessPermission === 'ADMIN'}
              />
            ) : tab === 'tags' || tab === 'data' ? (
              <ProjectDataTab projectId={projectId} canEdit={Boolean(project && project.accessPermission !== 'VIEW')} />
            ) : tab === 'code' ? (
              <ProjectCodeTab projectId={projectId} openAssetId={openCodeAssetId} onCloseAsset={onCloseCodeAsset} />
            ) : tab === 'alarms' ? (
              <ProjectAlarmsTab
                projectId={projectId}
                canAcknowledge={Boolean(project && project.accessPermission !== 'VIEW')}
              />
            ) : tab === 'languages' ? (
              designerPanel
            ) : tab === 'settings' && project ? (
              <ProjectSettingsTab
                project={project}
                onSaved={(next) => {
                  onProjectLoaded?.(next)
                  onProjectSettingsSaved?.(next)
                }}
              />
            ) : null)}
        </div>
        {/* Its fixed height would fill most of the phone bottom sheet. */}
        <div className="contents max-md:hidden">
          <TagWatchPanel key={projectId} projectId={projectId} />
        </div>
      </div>

      {/* Screen Edit/Create Modal */}
      <ScreenFormDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        projectId={projectId}
        screenToEdit={editing}
        onSave={saveScreen}
        screenWidth={project?.screenWidth ?? 1920}
        screenHeight={project?.screenHeight ?? 1080}
      />
      <Dialog open={localizationOpen} onOpenChange={setLocalizationDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="flex flex-col h-[min(820px,calc(100dvh-32px))] w-[min(1280px,calc(100vw-32px))] max-w-none gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">{t('designer.sidebar.localizationDialogTitle')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('designer.sidebar.localizationDialogDescription')}
          </DialogDescription>
          <ProjectLocalizationPanel
            projectId={projectId}
            canEdit={project?.accessPermission !== 'VIEW' && !localizationWriteDisabled}
            closeGuardRef={localizationCloseGuardRef}
            onClose={() => setLocalizationDialogOpen(false)}
            focusRequest={glossaryFocus}
            onAttachKey={attachGlossaryKey}
            attachDisabledReason={attachDisabledReason}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={accessOpen} onOpenChange={setAccessOpen}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[min(820px,calc(100dvh-32px))] w-[min(880px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">{t('runtime.access.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('runtime.access.dialogDescription')}</DialogDescription>
          <ProjectRuntimeAccessPanel
            projectId={projectId}
            canManage={project?.accessPermission === 'ADMIN'}
            onClose={() => setAccessOpen(false)}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={dataManagerOpen} onOpenChange={setDataManagerOpen}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[min(820px,calc(100dvh-32px))] w-[min(1240px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">{t('designer.sidebar.tagManagerDialogTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('designer.sidebar.tagManagerDialogDescription')}</DialogDescription>
          <ProjectDataTab
            projectId={projectId}
            canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
            onClose={() => setDataManagerOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </aside>
  )
}
