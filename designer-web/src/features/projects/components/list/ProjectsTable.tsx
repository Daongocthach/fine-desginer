import { useTranslation } from 'react-i18next'
import { SortableHeaderButton } from '@/common/components/data-table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import type { SortState } from '@/hooks/useSortState'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'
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
  'h-10 bg-card px-4 text-xs font-medium normal-case tracking-normal text-muted-foreground whitespace-nowrap'
const cellClassName = 'px-4 py-3.5'
/** Action column stays pinned to the right edge with a divider, like a frozen column. */
const stickyActionClassName = 'sticky right-0 z-10 border-l border-border shadow-[-8px_0_12px_-10px_rgb(0_0_0/0.25)]'

export function ProjectsTable({ projects, canOpenDesigner, sort, onSort, onAction }: ProjectsTableProps) {
  const { t } = useTranslation()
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
    <Table
      wrapperClassName="rounded-none border-0 min-h-56 scrollbar-visible"
      className="w-full min-w-4xl text-left border-separate border-spacing-0"
    >
      <TableHeader className="sticky top-0 z-20">
        <TableRow className="hover:bg-transparent [&>th]:border-b [&>th]:border-border">
          <TableHead className={cn(headClassName, 'min-w-56')}>
            {sortable('name', t('projects.columns.name'))}
          </TableHead>
          <TableHead className={cn(headClassName, 'min-w-28')}>{t('projects.columns.status')}</TableHead>
          <TableHead className={cn(headClassName, 'min-w-44')}>{t('projects.columns.description')}</TableHead>
          <TableHead className={cn(headClassName, 'min-w-28')}>{t('projects.columns.members')}</TableHead>
          <TableHead className={cn(headClassName, stickyActionClassName, 'text-center w-20')}>
            {t('projects.columns.actions')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => {
          const canManage = canManageProject(user, project)
          const isDraft = !project.publishedAt && !project.publishedVersion

          return (
            <TableRow
              key={project.id}
              className={cn(
                'transition-colors hover:bg-accent [&>td]:border-b [&>td]:border-border last:[&>td]:border-b-0',
                canOpenDesigner && 'cursor-pointer',
              )}
              onClick={(event) => open.onClick(event, project)}
              onKeyDown={(event) => open.onKeyDown(event, project)}
              tabIndex={canOpenDesigner ? 0 : undefined}
            >
              <TableCell className={cellClassName}>
                <div className="flex items-center gap-3 min-w-48">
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
                        'w-9 h-9 rounded-lg shrink-0 transition-opacity',
                        canOpenDesigner && 'cursor-pointer hover:opacity-90',
                      )}
                    />
                  </ProjectDesignerLink>
                  <div className="min-w-0">
                    <ProjectDesignerLink
                      project={project}
                      enabled={canOpenDesigner}
                      className={cn(
                        'text-sm font-medium text-foreground transition-colors block truncate max-w-44',
                        canOpenDesigner && 'hover:text-primary',
                      )}
                    >
                      {project.name}
                    </ProjectDesignerLink>
                    <span className="text-xs text-muted-foreground block mt-0.5 tracking-normal truncate max-w-44">
                      {project.code}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className={cn(cellClassName, 'whitespace-nowrap')}>
                <div className="flex flex-wrap gap-1.5">
                  <ProjectStatusBadge status={project.status} isDraft={isDraft} appearance="soft" />
                </div>
              </TableCell>
              <TableCell className={cellClassName}>
                <SimpleTooltip content={project.description}>
                  <div className="text-sm text-muted-foreground max-w-72 line-clamp-2 leading-snug">
                    {project.description || t('projects.noDescription')}
                  </div>
                </SimpleTooltip>
              </TableCell>
              <TableCell
                className={cn(cellClassName, 'whitespace-nowrap')}
                onClick={(event) => event.stopPropagation()}
              >
                <ProjectMembersAvatarGroup
                  project={project}
                  canManage={canAddProjectMembers(user, project)}
                  onManageMembers={(target) => onAction('members', target)}
                />
              </TableCell>
              <TableCell
                className={cn(
                  cellClassName,
                  stickyActionClassName,
                  'bg-card text-center whitespace-nowrap transition-colors group-hover:bg-accent',
                )}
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
