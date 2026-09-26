import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/sonner'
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
  PanelLeftClose,
  Settings2,
} from 'lucide-react'
import type { Project } from '@/features/projects/project.types'
import ProjectLocalizationPanel from '@/features/projects/components/ProjectLocalizationPanel'
import { useProject } from '@/features/projects/use-projects'
import ScreenModal from '@/features/screens/components/ScreenModal'
import type { Screen, ScreenPayload } from '@/features/screens/screen.types'
import { useProjectScreens, useScreenMutations } from '@/features/screens/use-screens'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import { cn } from '@/lib/utils'

import ProjectScreensTab from './sidebar/ProjectScreensTab'
import ProjectCommunicationTab from './sidebar/ProjectCommunicationTab'
import ProjectDataTab from './sidebar/ProjectDataTab'
import ProjectCodeTab from './sidebar/ProjectCodeTab'
import ProjectAlarmsTab from './sidebar/ProjectAlarmsTab'
import ProjectSettingsTab from './sidebar/ProjectSettingsTab'

export type ProjectSidebarTab =
  | 'widgets'
  | 'components'
  | 'screens'
  | 'communication'
  | 'tags'
  | 'data'
  | 'code'
  | 'alarms'
  | 'agent'
  | 'languages'
  | 'settings'

interface TabDef {
  id: ProjectSidebarTab
  labelKey: string
  shortLabelKey: string
  defaultLabel: string
  defaultShortLabel: string
  icon: typeof Blocks
}

const TABS: readonly TabDef[] = [
  {
    id: 'widgets',
    labelKey: 'designer.sidebar.widgetsLabel',
    shortLabelKey: 'designer.sidebar.widgets',
    defaultLabel: 'Widget Library',
    defaultShortLabel: 'Widgets',
    icon: Blocks,
  },
  {
    id: 'screens',
    labelKey: 'designer.sidebar.screensLabel',
    shortLabelKey: 'designer.sidebar.screens',
    defaultLabel: 'Screens',
    defaultShortLabel: 'Screens',
    icon: Layers3,
  },
  {
    id: 'communication',
    labelKey: 'designer.sidebar.communicationLabel',
    shortLabelKey: 'designer.sidebar.communication',
    defaultLabel: 'Communication / Data Sources',
    defaultShortLabel: 'Communication',
    icon: Cable,
  },
  {
    id: 'tags',
    labelKey: 'designer.sidebar.tagsLabel',
    shortLabelKey: 'designer.sidebar.tags',
    defaultLabel: 'Data Manager / Tags',
    defaultShortLabel: 'Tags',
    icon: Database,
  },
  {
    id: 'code',
    labelKey: 'designer.sidebar.codeLabel',
    shortLabelKey: 'designer.sidebar.code',
    defaultLabel: 'Scripts & Logic',
    defaultShortLabel: 'Code',
    icon: Code2,
  },
  {
    id: 'alarms',
    labelKey: 'designer.sidebar.alarmsLabel',
    shortLabelKey: 'designer.sidebar.alarms',
    defaultLabel: 'Alarms & History',
    defaultShortLabel: 'Alarms',
    icon: BellRing,
  },
  {
    id: 'agent',
    labelKey: 'designer.sidebar.agentLabel',
    shortLabelKey: 'designer.sidebar.agent',
    defaultLabel: 'AI Design Assistant',
    defaultShortLabel: 'Agent',
    icon: Bot,
  },
  {
    id: 'languages',
    labelKey: 'designer.sidebar.languagesLabel',
    shortLabelKey: 'designer.sidebar.languages',
    defaultLabel: 'Project Languages & Translations',
    defaultShortLabel: 'Ngôn ngữ',
    icon: Languages,
  },
  {
    id: 'settings',
    labelKey: 'designer.sidebar.settingsLabel',
    shortLabelKey: 'designer.sidebar.settings',
    defaultLabel: 'Project Settings',
    defaultShortLabel: 'Settings',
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
  agentPanel: ReactNode
  tagValues?: TagValueSnapshot
  onProjectLoaded?: (project: Project) => void
  onProjectSettingsSaved?: (project: Project) => void
  localizationWriteDisabled?: boolean
}

export default function DesignerProjectSidebar({
  projectId,
  openCodeAssetId,
  onCloseCodeAsset,
  screenId,
  tab,
  onTabChange,
  onClose,
  designerPanel,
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
  const { create, update } = useScreenMutations()
  const project = projectQuery.data ?? null
  const screens = screensQuery.data ?? []
  const [editing, setEditing] = useState<Screen | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [localizationOpen, setLocalizationOpen] = useState(false)
  const [dataManagerOpen, setDataManagerOpen] = useState(false)
  const localizationCloseGuardRef = useRef(true)

  const setLocalizationDialogOpen = (open: boolean) => {
    if (!open && !localizationCloseGuardRef.current) {
      toast.info('Đợi bản dịch tự động lưu trước khi đóng.')
      return
    }
    setLocalizationOpen(open)
  }

  useEffect(() => {
    if (project) onProjectLoaded?.(project)
  }, [onProjectLoaded, project])

  const saveScreen = async (payload: ScreenPayload, id?: string) => {
    const saved = id ? await update.mutateAsync({ id, payload }) : await create.mutateAsync(payload)
    setModalOpen(false)
    navigate(`/designer/${saved.id}`)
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
        'flex h-full w-full shrink-0 border-r border-slate-200/80 bg-white text-xs text-slate-800 shadow-xs dark:border-slate-800/80 dark:bg-[#080e1a] dark:text-slate-200',
        tab === 'agent' ? 'max-w-[480px]' : 'max-w-[384px]',
      )}
    >
      {/* Navigation Rail */}
      <nav
        className="flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-slate-50/75 pt-2.5 pb-6 sm:pb-8 px-1 dark:border-slate-800/80 dark:bg-[#070d18] overflow-y-auto scrollbar-none [padding-bottom:max(1.5rem,env(safe-area-inset-bottom,0px)+0.75rem)]"
        aria-label="Project sidebar tabs"
      >
        {/* Main Tools Group */}
        <div className="flex w-full flex-col items-center gap-1">
          {TABS.map((item) => {
            const Icon = item.icon
            const isActive =
              (item.id === 'languages' && localizationOpen) ||
              (item.id === 'tags' && dataManagerOpen) ||
              (item.id !== 'languages' &&
                (tab === item.id ||
                  (item.id === 'widgets' && tab === 'components') ||
                  (item.id === 'tags' && tab === 'data')))
            const label = t(item.labelKey, item.defaultLabel)
            const shortLabel = t(item.shortLabelKey, item.defaultShortLabel)

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'languages') setLocalizationDialogOpen(true)
                  else if (item.id === 'tags') setDataManagerOpen(true)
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
            aria-label={t('designer.sidebar.collapseSidebar', 'Thu gọn thanh bên trái')}
            title={t('designer.sidebar.collapseSidebar', 'Thu gọn thanh bên trái')}
          >
            <PanelLeftClose size={17} className="shrink-0" />
            <span className="w-full px-0.5 text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word]">
              {t('designer.sidebar.collapse', 'Thu gọn')}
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
            <ProjectDataTab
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
      <ScreenModal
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
          className="flex flex-col h-[min(820px,calc(100dvh-32px))] w-[min(1280px,calc(100vw-32px))] max-w-none gap-0 overflow-hidden rounded-md border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">Quản lý ngôn ngữ dự án</DialogTitle>
          <DialogDescription className="sr-only">
            Cấu hình ngôn ngữ và chỉnh sửa bảng bản dịch cho các widget trong dự án.
          </DialogDescription>
          <ProjectLocalizationPanel
            projectId={projectId}
            canEdit={project?.accessPermission !== 'VIEW' && !localizationWriteDisabled}
            closeGuardRef={localizationCloseGuardRef}
            onClose={() => setLocalizationDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={dataManagerOpen} onOpenChange={setDataManagerOpen}>
        <DialogContent
          showCloseButton
          className="flex h-[min(760px,calc(100dvh-32px))] w-[min(1180px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-md border border-border bg-card p-0 shadow-2xl"
        >
          <DialogTitle className="sr-only">Quản lý biến</DialogTitle>
          <DialogDescription className="sr-only">
            Danh sách biến của dự án và thông tin chi tiết của biến đang chọn.
          </DialogDescription>
          <ProjectDataTab
            projectId={projectId}
            tagValues={tagValues}
            canEdit={Boolean(project && project.accessPermission !== 'VIEW')}
          />
        </DialogContent>
      </Dialog>
    </aside>
  )
}
