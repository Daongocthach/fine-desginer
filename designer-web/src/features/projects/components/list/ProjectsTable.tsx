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
  'h-auto bg-pj-surface px-4 py-3 text-pj-body font-medium normal-case tracking-normal text-pj-fg-2 whitespace-nowrap'
const cellClassName = 'px-4 py-2.5 text-xs'
/** Action column stays pinned to the right edge when the table scrolls horizontally. */
const stickyActionClassName = 'sticky right-0 z-10'
const sortButtonClassName = 'font-medium text-pj-fg-2 hover:text-pj-fg'

/** First line of the description is the headline; the rest is shown muted underneath. */
function splitDescription(description?: string | null) {
  const [headline = '', ...rest] = (description ?? '').trim().split(/\r?\n/)
  return { headline: headline.trim(), detail: rest.join(' ').trim() }
}

export function ProjectsTable({ projects, canOpenDesigner, sort, onSort, onAction }: ProjectsTableProps) {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const open = useProjectOpenHandlers(canOpenDesigner)
  const sortable = (field: ProjectSortField, label: string, hideIcon = false) => (
    <SortableHeaderButton
      className={sortButtonClassName}
      activeOrder={sort.field === field ? sort.order : undefined}
      onSort={() => onSort(field)}
      hideIcon={hideIcon}
    >
      {label}
    </SortableHeaderButton>
  )

  return (
    <Table
      wrapperClassName="rounded-none border-0 bg-pj-surface flex-none h-auto scrollbar-visible"
      className="w-full min-w-4xl table-fixed text-left border-separate border-spacing-0"
    >
      <TableHeader className="sticky top-0 z-20 [&_tr]:border-0">
        <TableRow className="border-0 hover:bg-transparent [&>th]:border-b [&>th]:border-pj-border">
          <TableHead className={cn(headClassName, 'w-[34%]')}>{sortable('name', t('projects.columns.name'))}</TableHead>
          <TableHead className={cn(headClassName, 'w-[15%]')}>
            {sortable('status', t('projects.columns.status'))}
          </TableHead>
          <TableHead className={cn(headClassName, 'w-[32%]')}>
            {sortable('description', t('projects.columns.description'))}
          </TableHead>
          <TableHead className={cn(headClassName, 'w-[14%]')}>{t('projects.columns.members')}</TableHead>
          <TableHead className={cn(headClassName, stickyActionClassName, 'w-[8%] text-right')}>
            <span className="pr-2">{t('projects.columns.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y-0">
        {projects.map((project) => {
          const canManage = canManageProject(user, project)
          const isDraft = !project.publishedAt && !project.publishedVersion
          const { headline, detail } = splitDescription(project.description)

          return (
            <TableRow
              key={project.id}
              className={cn(
                'group border-0 transition-colors hover:bg-pj-row-hover [&>td]:border-b [&>td]:border-pj-divider last:[&>td]:border-b-0',
                canOpenDesigner && 'cursor-pointer',
              )}
              onClick={(event) => open.onClick(event, project)}
              onKeyDown={(event) => open.onKeyDown(event, project)}
              tabIndex={canOpenDesigner ? 0 : undefined}
            >
              <TableCell className={cellClassName}>
                <div className="flex items-center gap-3">
                  <ProjectDesignerLink
                    project={project}
                    enabled={canOpenDesigner}
                    className="block shrink-0"
                    title={t('projects.actions.openDesigner')}
                  >
                    <ProjectThumbnail
                      src={project.thumbnailUrl}
                      alt={project.name}
                      presetName={project.name}
                      appearance="icon"
                      className="h-8 w-8 shrink-0 rounded-full"
                    />
                  </ProjectDesignerLink>
                  <div className="min-w-0">
                    <ProjectDesignerLink
                      project={project}
                      enabled={canOpenDesigner}
                      className="block truncate text-pj-body font-medium leading-tight text-pj-fg transition-colors group-hover:text-pj-accent"
                    >
                      {project.name}
                    </ProjectDesignerLink>
                    <p className="mt-0.5 truncate text-2xs text-pj-muted">{project.code}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell className={cn(cellClassName, 'whitespace-nowrap')}>
                <ProjectStatusBadge status={project.status} isDraft={isDraft} appearance="soft" />
              </TableCell>
              <TableCell className={cellClassName}>
                <SimpleTooltip content={project.description}>
                  <div className="max-w-[280px]">
                    {headline ? (
                      <>
                        <p className="truncate text-pj-body text-pj-fg">{headline}</p>
                        {detail && <p className="mt-0.5 truncate text-xs text-pj-muted">{detail}</p>}
                      </>
                    ) : (
                      <p className="truncate text-pj-body text-pj-muted">{t('projects.noDescription')}</p>
                    )}
                  </div>
                </SimpleTooltip>
              </TableCell>
              <TableCell className={cellClassName} onClick={(event) => event.stopPropagation()}>
                <ProjectMembersAvatarGroup
                  project={project}
                  canManage={canAddProjectMembers(user, project)}
                  onManageMembers={(target) => onAction('members', target)}
                  avatarSize="sm"
                />
              </TableCell>
              <TableCell
                className={cn(
                  cellClassName,
                  stickyActionClassName,
                  'bg-pj-surface text-right whitespace-nowrap transition-colors group-hover:bg-pj-row-hover',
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
