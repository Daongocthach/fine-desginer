import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, Blocks, Bot, Cable, Code2, Database, Layers3, PanelLeftClose, Settings2 } from 'lucide-react'
import type { Project } from '@/features/projects/project.types'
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
  'components' | 'agent' | 'screens' | 'communication' | 'data' | 'code' | 'alarms' | 'settings'

interface TabDef {
  id: ProjectSidebarTab
  label: string
  shortLabel: string
  icon: typeof Blocks
}

const MAIN_TABS: readonly TabDef[] = [
  { id: 'components', label: 'Component Library', shortLabel: 'Components', icon: Blocks },
  { id: 'screens', label: 'Màn hình / Screens', shortLabel: 'Screens', icon: Layers3 },
  { id: 'communication', label: 'Communication / Data Sources', shortLabel: 'Communication', icon: Cable },
  { id: 'data', label: 'Data Manager / Tags', shortLabel: 'Data', icon: Database },
  { id: 'code', label: 'Scripts & Logic', shortLabel: 'Code', icon: Code2 },
  { id: 'alarms', label: 'Cảnh báo / Alarm & History', shortLabel: 'Alarms', icon: BellRing },
] as const

const AGENT_TAB: TabDef = {
  id: 'agent',
  label: 'AI Design Assistant',
  shortLabel: 'Agent',
  icon: Bot,
}

const SETTINGS_TAB: TabDef = {
  id: 'settings',
  label: 'Cài đặt dự án',
  shortLabel: 'Settings',
  icon: Settings2,
}

export interface DesignerProjectSidebarProps {
  projectId: string
  screenId: string
  tab: ProjectSidebarTab
  onTabChange: (tab: ProjectSidebarTab) => void
  onClose: () => void
  designerPanel: ReactNode
  agentPanel: ReactNode
  tagValues?: TagValueSnapshot
  onProjectLoaded?: (project: Project) => void
}

export default function DesignerProjectSidebar({
  projectId,
  screenId,
  tab,
  onTabChange,
  onClose,
  designerPanel,
  agentPanel,
  tagValues,
  onProjectLoaded,
}: DesignerProjectSidebarProps) {
  const navigate = useNavigate()
  const projectQuery = useProject(projectId)
  const screensQuery = useProjectScreens(projectId)
  const { create, update } = useScreenMutations()
  const project = projectQuery.data ?? null
  const screens = screensQuery.data ?? []
  const [editing, setEditing] = useState<Screen | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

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
    <aside className="flex h-full w-[384px] shrink-0 border-r border-slate-200/80 bg-white text-xs text-slate-800 shadow-xs dark:border-slate-800/80 dark:bg-[#080e1a] dark:text-slate-200">
      {/* Navigation Rail */}
      <nav
        className="flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-slate-50/75 py-2.5 px-1 dark:border-slate-800/80 dark:bg-[#070d18] overflow-y-auto scrollbar-none"
        aria-label="Project sidebar tabs"
      >
        {/* Main Tools Group */}
        <div className="flex w-full flex-col items-center gap-1">
          {MAIN_TABS.map((item) => {
            const Icon = item.icon
            const isActive = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  'relative flex w-full flex-col items-center justify-center rounded-xl py-2 px-1 transition-all gap-1 cursor-pointer',
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="w-full text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] hyphens-auto px-0.5">
                  {item.shortLabel}
                </span>
              </button>
            )
          })}
        </div>

        {/* Bottom Actions: Settings & Collapse */}
        <div className="flex w-full flex-col items-center gap-1 pt-1">
          <div className="my-1 h-px w-8 bg-slate-200/80 dark:bg-slate-800/80" />

          {/* Settings Tab Button */}
          {(() => {
            const Icon = SETTINGS_TAB.icon
            const isActive = tab === SETTINGS_TAB.id
            return (
              <button
                type="button"
                onClick={() => onTabChange(SETTINGS_TAB.id)}
                title={SETTINGS_TAB.label}
                aria-label={SETTINGS_TAB.label}
                className={cn(
                  'relative flex w-full flex-col items-center justify-center rounded-xl py-2 px-1 transition-all gap-1 cursor-pointer',
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="w-full text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] hyphens-auto px-0.5">
                  {SETTINGS_TAB.shortLabel}
                </span>
              </button>
            )
          })()}

          {(() => {
            const Icon = AGENT_TAB.icon
            const isActive = tab === AGENT_TAB.id
            return (
              <button
                type="button"
                onClick={() => onTabChange(AGENT_TAB.id)}
                title={AGENT_TAB.label}
                aria-label={AGENT_TAB.label}
                className={cn(
                  'relative flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-all',
                  isActive
                    ? 'bg-blue-600 font-semibold text-white shadow-xs'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="w-full px-0.5 text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] hyphens-auto">
                  {AGENT_TAB.shortLabel}
                </span>
              </button>
            )
          })()}

          {/* Collapse Button */}
          <button
            type="button"
            onClick={onClose}
            className="flex w-full flex-col items-center justify-center rounded-xl py-2 px-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 gap-1 cursor-pointer"
            aria-label="Thu gọn thanh bên trái"
            title="Thu gọn thanh bên trái"
          >
            <PanelLeftClose size={17} className="shrink-0" />
            <span className="w-full text-center text-[9.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] px-0.5">
              Thu gọn
            </span>
          </button>
        </div>
      </nav>

      {/* Tab Content Panel */}
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
        {tab === 'components' ? (
          designerPanel
        ) : tab === 'agent' ? (
          agentPanel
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
        ) : tab === 'data' ? (
          <ProjectDataTab projectId={projectId} tagValues={tagValues} />
        ) : tab === 'code' ? (
          <ProjectCodeTab />
        ) : tab === 'alarms' ? (
          <ProjectAlarmsTab />
        ) : tab === 'settings' && project ? (
          <ProjectSettingsTab
            project={project}
            onSaved={(next) => {
              onProjectLoaded?.(next)
            }}
          />
        ) : null}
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
    </aside>
  )
}
