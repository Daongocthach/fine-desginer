import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  BellRing,
  Blocks,
  Bot,
  Cable,
  Code2,
  Database,
  Languages,
  Layers3,
  LayoutTemplate,
  PanelLeftClose,
  Settings2,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { Project } from '@/features/projects/types'
import { ProjectLocalizationPanel } from '@/features/projects/components/localization/ProjectLocalizationPanel'
import { useProject } from '@/features/projects/hooks'
import { ProjectRuntimeAccessPanel } from '@/features/runtime/components/ProjectRuntimeAccessPanel'
import { ScreenFormDialog } from '@/features/screens/components/ScreenFormDialog'
import type { Screen, ScreenPayload } from '@/features/screens/types'
import { useCreateScreen, useProjectScreens, useUpdateScreen } from '@/features/screens/hooks'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { ProjectNavRail } from './sidebar/ProjectNavRail'
import { readProjectPanelIntent } from '../utils/project-nav.utils'

import { ProjectScreensTab } from './sidebar/ProjectScreensTab'
import { ProjectCommunicationTab } from './sidebar/ProjectCommunicationTab'
import { DatabaseConnectionsSidebarPanel } from '@/features/database-connections/components/DatabaseConnectionsSidebarPanel'
import { ProjectDataTab } from './sidebar/ProjectDataTab'
import { ProjectCodeTab } from './sidebar/ProjectCodeTab'
import { ProjectAlarmsTab } from './sidebar/ProjectAlarmsTab'
import { ProjectSettingsTab } from './sidebar/ProjectSettingsTab'

import type { ProjectSidebarTab } from '../types/designer.types'

export type { ProjectSidebarTab }

interface TabDef {
  id: ProjectSidebarTab
  labelKey: string
  shortLabelKey: string
  icon: typeof Blocks
}

const TABS: readonly TabDef[] = [
  {
    id: 'widgets',
    labelKey: 'designer.sidebar.widgetsLabel',
    shortLabelKey: 'designer.sidebar.widgets',
    icon: Blocks,
  },
  {
    id: 'templates',
    labelKey: 'designer.sidebar.templatesLabel',
    shortLabelKey: 'designer.sidebar.templates',
    icon: LayoutTemplate,
  },
  {
    id: 'screens',
    labelKey: 'designer.sidebar.screensLabel',
    shortLabelKey: 'designer.sidebar.screens',
    icon: Layers3,
  },
  {
    id: 'communication',
    labelKey: 'designer.sidebar.communicationLabel',
    shortLabelKey: 'designer.sidebar.communication',
    icon: Cable,
  },
  {
    id: 'tags',
    labelKey: 'designer.sidebar.tagsLabel',
    shortLabelKey: 'designer.sidebar.tags',
    icon: Database,
  },
  {
    id: 'code',
    labelKey: 'designer.sidebar.codeLabel',
    shortLabelKey: 'designer.sidebar.code',
    icon: Code2,
  },
  {
    id: 'alarms',
    labelKey: 'designer.sidebar.alarmsLabel',
    shortLabelKey: 'designer.sidebar.alarms',
    icon: BellRing,
  },
  {
    id: 'agent',
    labelKey: 'designer.sidebar.agentLabel',
    shortLabelKey: 'designer.sidebar.agent',
    icon: Bot,
  },
  {
    id: 'languages',
    labelKey: 'designer.sidebar.languagesLabel',
    shortLabelKey: 'designer.sidebar.languages',
    icon: Languages,
  },
  {
    id: 'access',
    labelKey: 'runtime.access.sidebarLabel',
    shortLabelKey: 'runtime.access.sidebarShort',
    icon: ShieldCheck,
  },
  {
    id: 'settings',
    labelKey: 'designer.sidebar.settingsLabel',
    shortLabelKey: 'designer.sidebar.settings',
    icon: Settings2,
  },
] as const

export interface DesignerProjectSidebarProps {
  openCodeAssetId?: string
  onCloseCodeAsset?: () => void
  projectId: string
  screenId: string
  tab: ProjectSidebarTab
  onTabChange: (tab: ProjectSidebarTab) => void
  onClose: () => void
  designerPanel: ReactNode
  /** Layout template gallery (see `ProjectTemplatesTab`). */
  templatesPanel?: ReactNode
  agentPanel: ReactNode
  onProjectLoaded?: (project: Project) => void
  onProjectSettingsSaved?: (project: Project) => void
  localizationWriteDisabled?: boolean
}

export function DesignerProjectSidebar({
  projectId,
  openCodeAssetId,
  onCloseCodeAsset,
  screenId,
  tab,
  onTabChange,
  onClose,
  designerPanel,
  templatesPanel,
  agentPanel,
  onProjectLoaded,
  onProjectSettingsSaved,
  localizationWriteDisabled = false,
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

  useEffect(() => {
    const intent = readProjectPanelIntent(location.state)
    if (intent) {
      if (intent === 'tags') setDataManagerOpen(true)
      else if (intent === 'languages') setLocalizationOpen(true)
      else if (intent === 'access') setAccessOpen(true)
      navigate(location.pathname + location.search, {
        replace: true,
        state: null,
      })
    }
  }, [location, navigate])

  const setLocalizationDialogOpen = (open: boolean) => {
    if (!open && !localizationCloseGuardRef.current) {
      toast.info(t('designer.sidebar.waitForTranslationsAutosave'))
      return
    }
    setLocalizationOpen(open)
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
        className="absolute left-full top-1 z-30 h-9 w-7 rounded-none rounded-r-md border border-l-0 border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground"
        aria-label={t('designer.sidebar.collapseSidebar')}
        title={t('designer.sidebar.collapseSidebar')}
      >
        <PanelLeftClose size={15} />
      </Button>

      {/* Navigation Rail */}
      <ProjectNavRail
        isItemActive={(id) => {
          if (id === 'languages') return localizationOpen
          if (id === 'tags') return dataManagerOpen
          if (id === 'access') return accessOpen
          return (
            (tab as string) === id ||
            (id === 'widgets' && tab === 'components') ||
            ((id as string) === 'tags' && tab === 'data')
          )
        }}
        onSelect={(id) => {
          if (id === 'languages') {
            setLocalizationDialogOpen(true)
          } else if (id === 'tags') {
            setDataManagerOpen(true)
          } else if (id === 'access') {
            setAccessOpen(true)
          } else {
            onTabChange(id)
          }
        }}
      />

      {/* Tab Content Panel */}
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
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
            <DatabaseConnectionsSidebarPanel projectId={projectId} canManage={project?.accessPermission === 'ADMIN'} />
          ) : tab === 'tags' || tab === 'data' ? (
            <ProjectDataTab projectId={projectId} canEdit={Boolean(project && project.accessPermission !== 'VIEW')} />
          ) : tab === 'code' ? (
            <ProjectCodeTab projectId={projectId} openAssetId={openCodeAssetId} onCloseAsset={onCloseCodeAsset} />
          ) : tab === 'alarms' ? (
            <ProjectAlarmsTab />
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
          showCloseButton
          className="flex h-[min(760px,calc(100dvh-32px))] w-[min(1180px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-md border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">{t('designer.sidebar.tagManagerDialogTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('designer.sidebar.tagManagerDialogDescription')}</DialogDescription>
          <ProjectDataTab projectId={projectId} canEdit={Boolean(project && project.accessPermission !== 'VIEW')} />
        </DialogContent>
      </Dialog>
    </aside>
  )
}
