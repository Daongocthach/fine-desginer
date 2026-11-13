import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PanelLeftClose } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
import { RestApiSidebarPanel } from '@/features/rest-api/components/RestApiSidebarPanel'
import { ProjectDataTab } from './sidebar/ProjectDataTab'
import { TagWatchPanel } from './sidebar/TagWatchPanel'
import { SidebarScreensSection } from './sidebar/SidebarScreensSection'
import { ProjectCodeTab } from './sidebar/ProjectCodeTab'
import { ProjectAlarmsTab } from './sidebar/ProjectAlarmsTab'
import { ProjectLanguagesTab } from './sidebar/ProjectLanguagesTab'
import { ProjectSettingsTab } from './sidebar/ProjectSettingsTab'

import type { ProjectSidebarTab } from '../types/designer.types'

export type { ProjectSidebarTab }

/** Tabs where live tag values help; elsewhere the watch list would only take room. */
const TAG_WATCH_TABS: readonly ProjectSidebarTab[] = [
  'widgets',
  'components',
  'screens',
  'communication',
  'tags',
  'data',
]

/** Project dialogs the header navigation can open; `id` makes each click a new request. */
export interface ProjectDialogRequest {
  id: number
  dialog: 'languages' | 'access'
}

export interface DesignerProjectSidebarProps {
  openCodeAssetId?: string
  onCloseCodeAsset?: () => void
  projectId: string
  screenId: string
  tab: ProjectSidebarTab
  dialogRequest?: ProjectDialogRequest | null
  /** Opens a sidebar tab, e.g. the tag manager asked for by a link. */
  onShowTab?: (tab: ProjectSidebarTab) => void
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
  onShowTab,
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
  }

  // The header navigation asks for a dialog the same way: open it once per request.
  const [handledDialogRequestId, setHandledDialogRequestId] = useState<number | null>(null)
  if (dialogRequest && handledDialogRequestId !== dialogRequest.id) {
    setHandledDialogRequestId(dialogRequest.id)
    if (dialogRequest.dialog === 'languages') setLocalizationOpen(true)
  }

  useEffect(() => {
    const intent = readProjectPanelIntent(location.state)
    if (!intent) return
    // The tag manager is a sidebar tab, not a dialog.
    if (intent === 'tags' || intent === 'access' || intent === 'languages') onShowTab?.(intent)
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    })
  }, [location, navigate, onShowTab])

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

  const screensPanel = (
    <ProjectScreensTab
      projectId={projectId}
      currentScreenId={screenId}
      screens={screens}
      onRefresh={async () => {
        await screensQuery.refetch()
      }}
      onOpenCreateModal={handleOpenCreateModal}
      onOpenEditModal={handleOpenEditModal}
      canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
    />
  )

  return (
    <aside
      className={cn(
        'relative flex h-full w-full shrink-0 border-r border-border bg-background text-xs text-foreground',
      )}
    >
      <SimpleTooltip content={t('designer.sidebar.collapseSidebar')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="absolute left-full top-1 z-30 h-9 w-7 max-md:hidden rounded-none rounded-r-md border border-l-0 border-border bg-background/95 text-muted-foreground transition-all hover:w-8 hover:bg-accent hover:text-foreground"
          aria-label={t('designer.sidebar.collapseSidebar')}
        >
          <PanelLeftClose size={15} />
        </Button>
      </SimpleTooltip>

      {/* Tab Content Panel */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-hidden">
          <div className={cn('h-full', tab !== 'agent' && 'hidden')} aria-hidden={tab !== 'agent'}>
            {agentPanel}
          </div>
          {tab !== 'agent' &&
            (tab === 'widgets' || tab === 'components' ? (
              <div className="flex h-full min-h-0 flex-col">
                {/* Phones switch screens from their own tab of the bottom bar. */}
                <div className="contents max-md:hidden">
                  <SidebarScreensSection currentScreenName={screens.find((screen) => screen.id === screenId)?.name}>
                    {screensPanel}
                  </SidebarScreensSection>
                </div>
                <div className="min-h-0 flex-1">{designerPanel}</div>
              </div>
            ) : tab === 'templates' ? (
              templatesPanel
            ) : tab === 'screens' ? (
              screensPanel
            ) : tab === 'communication' ? (
              <ProjectCommunicationTab projectId={projectId} />
            ) : tab === 'database' ? (
              <DatabaseConnectionsSidebarPanel
                projectId={projectId}
                canManage={project?.accessPermission === 'ADMIN'}
              />
            ) : tab === 'restApi' ? (
              <RestApiSidebarPanel
                projectId={projectId}
                canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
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
            ) : tab === 'access' ? (
              <ProjectRuntimeAccessPanel projectId={projectId} canManage={project?.accessPermission === 'ADMIN'} />
            ) : tab === 'languages' ? (
              <ProjectLanguagesTab
                projectId={projectId}
                canEdit={Boolean(project && project.accessPermission !== 'VIEW') && !localizationWriteDisabled}
                onEditTranslations={() => setLocalizationOpen(true)}
              />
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
        {TAG_WATCH_TABS.includes(tab) && (
          <div className="contents max-md:hidden">
            <TagWatchPanel key={projectId} projectId={projectId} />
          </div>
        )}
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
          aria-describedby={undefined}
          className="flex flex-col h-[min(820px,calc(100dvh-32px))] w-[min(1280px,calc(100vw-32px))] max-w-none gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 shadow-xl"
        >
          <DialogTitle className="sr-only">{t('designer.sidebar.localizationDialogTitle')}</DialogTitle>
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
    </aside>
  )
}
