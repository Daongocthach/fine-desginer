import { useTranslation } from 'react-i18next'
import { SortableHeaderButton } from '@/common/components/data-table'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import type { SortState } from '@/hooks/useSortState'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'
import { formatDateParts } from '@/utils/date.utils'
import { useProjectOpenHandlers } from '../../hooks/useProjectOpenHandlers'
import type { Project } from '../../types'
import {
  canAddProjectMembers,
  canManageProject,
  isOperator,
  type ProjectSortField,
} from '../../utils/project-list.utils'
import { ProjectMembersAvatarGroup } from '../ProjectMembersAvatarGroup'
import { ProjectThumbnail } from '../ProjectThumbnail'
import type { ProjectActionHandler } from './project-actions'
import { ProjectActionsMenu } from './ProjectActionsMenu'
import { OperatorRuntimeLink, ProjectDesignerLink } from './ProjectLinks'
import { ProjectStatusBadge } from './ProjectStatusBadge'

interface ProjectsTableProps {
  projects: readonly Project[]
  canOpenDesigner: boolean
  sort: SortState<ProjectSortField>
  onSort: (field: ProjectSortField) => void
  onAction: ProjectActionHandler
}

const headClassName =
  'py-3.5 px-4 font-semibold text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 whitespace-nowrap'

export function ProjectsTable({ projects, canOpenDesigner, sort, onSort, onAction }: ProjectsTableProps) {
  const { t, i18n } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const open = useProjectOpenHandlers(canOpenDesigner)
  const sortable = (field: ProjectSortField, label: string, hideIcon = false) => (
    <SortableHeaderButton
      activeOrder={sort.field === field ? sort.order : undefined}
      onSort={() => onSort(field)}
      hideIcon={hideIcon}
    >
      {label}
    </SortableHeaderButton>
  )

  return (
    <Table wrapperClassName="flex-1 overflow-auto min-h-[220px]" className="w-full min-w-[1050px] text-left">
      <TableHeader className="sticky top-0 z-10 bg-[#f8fafc] border-b border-slate-200/80 dark:bg-[#09101d] dark:border-slate-800/90 shadow-2xs">
        <TableRow className="border-b border-slate-200/80 dark:border-slate-800/90 hover:bg-transparent">
          <TableHead className={cn(headClassName, 'min-w-[240px]')}>
            {sortable('name', t('projects.columns.name'))}
          </TableHead>
          <TableHead className={cn(headClassName, 'min-w-[220px]')}>{t('projects.columns.description')}</TableHead>
          <TableHead className={cn(headClassName, 'min-w-[120px]')}>{t('projects.columns.status')}</TableHead>
          <TableHead className={cn(headClassName, 'min-w-[90px]')}>
            {sortable('screens', t('projects.columns.screens'), true)}
          </TableHead>
          <TableHead className={cn(headClassName, 'min-w-[80px]')}>
            {sortable('tags', t('projects.columns.devices'), true)}
          </TableHead>
          <TableHead className={cn(headClassName, 'min-w-[140px]')}>
            {sortable('updatedAt', t('projects.columns.lastUpdated'))}
          </TableHead>
          <TableHead className={cn(headClassName, 'min-w-[140px]')}>{t('projects.columns.members')}</TableHead>
          <TableHead className={cn(headClassName, 'text-right min-w-[80px]')}>
            {t('projects.columns.actions')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => {
          const dateInfo = formatDateParts(project.updatedAt || project.createdAt, i18n.language)
          const canManage = canManageProject(user, project)
          const isDraft = !project.publishedAt && !project.publishedVersion

          return (
            <TableRow
              key={project.id}
              className={cn(
                'border-b border-slate-100 dark:border-slate-800/60 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30',
                canOpenDesigner && 'cursor-pointer',
              )}
              onClick={(event) => open.onClick(event, project)}
              onKeyDown={(event) => open.onKeyDown(event, project)}
              tabIndex={canOpenDesigner ? 0 : undefined}
            >
              <TableCell className="py-3.5 px-4">
                <div className="flex items-center gap-3 min-w-[200px]">
                  <ProjectDesignerLink
                    project={project}
                    enabled={canOpenDesigner}
                    className="shrink-0 block"
                    title={t('projects.actions.openDesigner')}
                  >
                    <ProjectThumbnail
                      src={project.thumbnailUrl}
                      alt={project.name}
                      presetName={project.name}
                      className={cn(
                        'w-11 h-11 rounded-lg shrink-0 transition-opacity shadow-2xs',
                        canOpenDesigner && 'cursor-pointer hover:opacity-90',
                      )}
                    />
                  </ProjectDesignerLink>
                  <div className="min-w-0">
                    <ProjectDesignerLink
                      project={project}
                      enabled={canOpenDesigner}
                      className={cn(
                        'text-sm font-bold text-slate-900 dark:text-white transition-colors block truncate max-w-[170px]',
                        canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                      )}
                    >
                      {project.name}
                    </ProjectDesignerLink>
                    <span className="text-xs text-slate-400 dark:text-slate-400 font-mono block mt-0.5 tracking-normal">
                      {project.code}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="py-3.5 px-4">
                <div
                  className="text-xs text-slate-500 dark:text-slate-400 max-w-[240px] line-clamp-2 leading-relaxed"
                  title={project.description || ''}
                >
                  {project.description || t('projects.noDescription')}
                </div>
              </TableCell>
              <TableCell className="py-3.5 px-4 whitespace-nowrap">
                <div className="flex flex-wrap gap-1.5">
                  <ProjectStatusBadge status={project.status} isDraft={isDraft} />
                </div>
              </TableCell>
              <TableCell className="py-3.5 px-4 whitespace-nowrap">
                <ProjectDesignerLink
                  project={project}
                  enabled={canOpenDesigner}
                  className={cn(
                    'text-sm font-medium text-slate-700 dark:text-slate-300 transition-colors inline-flex items-center gap-1',
                    canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                  )}
                  title={t('projects.actions.viewScreens')}
                >
                  <span>{project._count?.screens ?? 0}</span>
                </ProjectDesignerLink>
              </TableCell>
              <TableCell className="py-3.5 px-4 whitespace-nowrap">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{project.tagsCount}</span>
              </TableCell>
              <TableCell className="py-3.5 px-4 whitespace-nowrap">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">{dateInfo.date}</div>
                  <div className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">{dateInfo.time}</div>
                </div>
              </TableCell>
              <TableCell className="py-3.5 px-4 whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                <ProjectMembersAvatarGroup
                  project={project}
                  canManage={canAddProjectMembers(user, project)}
                  onManageMembers={(target) => onAction('members', target)}
                />
              </TableCell>
              <TableCell
                className="py-3.5 px-4 text-right whitespace-nowrap"
                onClick={(event) => event.stopPropagation()}
              >
                {isOperator(user) ? (
                  <OperatorRuntimeLink project={project} />
                ) : canManage ? (
                  <ProjectActionsMenu project={project} onAction={onAction} />
                ) : null}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
