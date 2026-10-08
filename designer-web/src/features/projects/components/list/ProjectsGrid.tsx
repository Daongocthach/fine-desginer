import { Layers, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/common/components/ui/card'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'
import { formatDateParts } from '@/utils/date.utils'
import { useProjectOpenHandlers } from '../../hooks/useProjectOpenHandlers'
import type { Project } from '../../types'
import { canAddProjectMembers, canManageProject, isOperator } from '../../utils/project-list.utils'
import { ProjectMembersAvatarGroup } from '../ProjectMembersAvatarGroup'
import { ProjectThumbnail } from '../ProjectThumbnail'
import type { ProjectActionHandler } from './project-actions'
import { ProjectCardActions } from './ProjectCardActions'
import { OperatorRuntimeLink, ProjectDesignerLink } from './ProjectLinks'
import { ProjectStatusBadge } from './ProjectStatusBadge'

interface ProjectsGridProps {
  projects: readonly Project[]
  canOpenDesigner: boolean
  onAction: ProjectActionHandler
}

export function ProjectsGrid({ projects, canOpenDesigner, onAction }: ProjectsGridProps) {
  const { t, i18n } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const open = useProjectOpenHandlers(canOpenDesigner)

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {projects.map((project) => {
        const dateInfo = formatDateParts(project.updatedAt || project.createdAt, i18n.language)
        const canManage = canManageProject(user, project)
        return (
          <Card
            key={project.id}
            className={cn(
              'overflow-hidden hover:border-blue-400 dark:hover:border-slate-700 transition-all flex flex-col group shadow-sm bg-white dark:bg-[#0b1324] border border-slate-200 dark:border-slate-800/80',
              canOpenDesigner && 'cursor-pointer',
            )}
            onClick={(event) => open.onClick(event, project)}
            onKeyDown={(event) => open.onKeyDown(event, project)}
            tabIndex={canOpenDesigner ? 0 : undefined}
          >
            <ProjectDesignerLink
              project={project}
              enabled={canOpenDesigner}
              className={cn(
                'relative h-32 w-full overflow-hidden bg-slate-100 dark:bg-slate-900 block group-hover:opacity-95 transition-opacity',
                canOpenDesigner && 'cursor-pointer',
              )}
              title={t('projects.actions.openDesigner')}
            >
              <ProjectThumbnail
                src={project.thumbnailUrl}
                alt={project.name}
                presetName={project.name}
                className="w-full h-full rounded-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20 dark:from-[#0b1324] dark:via-transparent dark:to-black/40" />
              <div className="absolute top-3 right-3 flex flex-col items-end gap-1 pointer-events-none">
                <ProjectStatusBadge status={project.status} />
              </div>
              <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-mono text-white border border-white/10 pointer-events-none">
                {project.code}
              </div>
            </ProjectDesignerLink>

            <CardContent className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <ProjectDesignerLink
                  project={project}
                  enabled={canOpenDesigner}
                  className={cn(
                    'text-base font-bold text-slate-900 dark:text-white transition-colors truncate block',
                    canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                  )}
                >
                  {project.name}
                </ProjectDesignerLink>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 min-h-8">
                  {project.description || t('projects.noDescription')}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 gap-2 text-center text-xs">
                <div className="bg-slate-50 border border-slate-200/80 dark:border-transparent dark:bg-[#070d18] rounded-xl p-2">
                  <div className="flex items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] mb-0.5">
                    <Layers size={13} aria-hidden="true" />
                    <span>{t('projects.columns.screens')}</span>
                  </div>
                  <strong className="text-sm text-slate-800 dark:text-slate-200">{project._count?.screens ?? 0}</strong>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 dark:border-transparent dark:bg-[#070d18] rounded-xl p-2">
                  <div className="flex items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] mb-0.5">
                    <Tag size={13} aria-hidden="true" />
                    <span>{t('projects.columns.tags')}</span>
                  </div>
                  <strong className="text-sm text-slate-800 dark:text-slate-200">{project.tagsCount}</strong>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <div onClick={(event) => event.stopPropagation()}>
                  <ProjectMembersAvatarGroup
                    project={project}
                    canManage={canAddProjectMembers(user, project)}
                    onManageMembers={(target) => onAction('members', target)}
                    avatarSize="sm"
                  />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">{dateInfo.date}</span>
              </div>

              {isOperator(user) ? (
                <div
                  className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/60 flex items-center justify-end"
                  onClick={(event) => event.stopPropagation()}
                >
                  <OperatorRuntimeLink project={project} />
                </div>
              ) : canManage ? (
                <div
                  className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/60 flex items-center justify-end gap-1.5"
                  onClick={(event) => event.stopPropagation()}
                >
                  <ProjectCardActions project={project} onAction={onAction} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
