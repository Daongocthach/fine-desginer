import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { useNavigate } from 'react-router-dom'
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
import type { Project } from '@/features/projects/types'
import { ProjectLocalizationPanel } from '@/features/projects/components/localization/ProjectLocalizationPanel'
import { useProject } from '@/features/projects/hooks'
import { ProjectRuntimeAccessPanel } from '@/features/runtime/components/ProjectRuntimeAccessPanel'
import { ScreenFormDialog } from '@/features/screens/components/ScreenFormDialog'
import type { Screen, ScreenPayload } from '@/features/screens/types'
import { useCreateScreen, useProjectScreens, useUpdateScreen } from '@/features/screens/hooks'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'

import { ProjectScreensTab } from './sidebar/ProjectScreensTab'
import { ProjectCommunicationTab } from './sidebar/ProjectCommunicationTab'
import { ProjectDataTab } from './sidebar/ProjectDataTab'
import { ProjectCodeTab } from './sidebar/ProjectCodeTab'
import { ProjectAlarmsTab } from './sidebar/ProjectAlarmsTab'
import { ProjectSettingsTab } from './sidebar/ProjectSettingsTab'
import type { TagValueSnapshot } from '@/features/tags/types'
import { useSimulatorTagValues } from '../hooks/useSimulatorValues'

export type ProjectSidebarTab =
  | 'widgets'
  | 'components'
  | 'templates'
  | 'screens'
  | 'communication'
  | 'tags'
  | 'data'
  | 'code'
  | 'alarms'
  | 'agent'
  | 'languages'
  | 'access'
  | 'settings'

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
  tagValues?: TagValueSnapshot
  onProjectLoaded?: (project: Project) => void
  onProjectSettingsSaved?: (project: Project) => void
  localizationWriteDisabled?: boolean
}

/**
 * The data tab with the simulator values. Reading them here keeps a pushed
 * value from re-rendering the whole sidebar.
 */
function LiveProjectDataTab({ tagValues, ...props }: ComponentProps<typeof ProjectDataTab>) {
  const simulatorValues = useSimulatorTagValues()
  return <ProjectDataTab {...props} tagValues={tagValues ?? simulatorValues} />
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
  tagValues,
  onProjectLoaded,
  onProjectSettingsSaved,
  localizationWriteDisabled = false,
}: DesignerProjectSidebarProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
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
        'flex h-full w-full shrink-0 border-r border-border bg-background text-xs text-foreground shadow-xs',
      )}
    >
      {/* Navigation Rail */}
      <nav
        className="flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-slate-50/75 pt-2.5 pb-6 sm:pb-8 px-1 dark:border-slate-800/80 dark:bg-[#070d18] overflow-y-auto scrollbar-none [padding-bottom:max(1.5rem,env(safe-area-inset-bottom,0px)+0.75rem)]"
        aria-label={t('designer.sidebar.projectTabsAria')}
      >
        {/* Main Tools Group */}
        <div className="flex w-full flex-col items-center gap-1">
          {TABS.map((item) => {
            const Icon = item.icon
            const isActive =
              (item.id === 'languages' && localizationOpen) ||
              (item.id === 'tags' && dataManagerOpen) ||
              (item.id === 'access' && accessOpen) ||
              (item.id !== 'languages' &&
                item.id !== 'access' &&
                (tab === item.id ||
                  (item.id === 'widgets' && tab === 'components') ||
                  (item.id === 'tags' && tab === 'data')))
            const label = t(item.labelKey)
            const shortLabel = t(item.shortLabelKey)

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'languages') setLocalizationDialogOpen(true)
                  else if (item.id === 'tags') setDataManagerOpen(true)
                  else if (item.id === 'access') setAccessOpen(true)
                  else onTabChange(item.id)
                }}
                title={label}
                aria-label={label}
                className={cn(
                  'relative flex w-full flex-col items-center justify-center rounded-xl py-2 px-1 transition-all gap-1 cursor-pointer',
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="w-full text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] hyphens-auto px-0.5">
                  {shortLabel}
                </span>
              </button>
            )
          })}
        </div>

        {/* Bottom Actions: Collapse */}
        <div className="mt-auto flex w-full flex-col items-center gap-1 pt-1">
          <div className="my-1 h-px w-8 bg-slate-200/80 dark:bg-slate-800/80" />

          {/* Collapse Button */}
          <button
            type="button"
            onClick={onClose}
            className="flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('designer.sidebar.collapseSidebar')}
            title={t('designer.sidebar.collapseSidebar')}
          >
            <PanelLeftClose size={17} className="shrink-0" />
            <span className="w-full px-0.5 text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word]">
              {t('designer.sidebar.collapse')}
            </span>
          </button>
        </div>
      </nav>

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
          ) : tab === 'tags' || tab === 'data' ? (
            <LiveProjectDataTab
              projectId={projectId}
              tagValues={tagValues}
              canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
            />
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
          <LiveProjectDataTab
            projectId={projectId}
            tagValues={tagValues}
            canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
          />
        </DialogContent>
      </Dialog>
    </aside>
  )
}
