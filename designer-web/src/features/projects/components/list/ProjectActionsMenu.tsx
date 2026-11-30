import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  History,
  MoreHorizontal,
  Play,
  Square,
  SquareArrowOutUpRight,
  SquarePen,
  Trash2,
  Upload,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { paths } from '@/constants/routes'
import type { Project } from '../../types'
import { runtimePublicUrl } from '../../utils/runtime-port.utils'
import type { ProjectActionHandler } from './project-actions'

/** Row menu of the project table. */
export function ProjectActionsMenu({ project, onAction }: { project: Project; onAction: ProjectActionHandler }) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-md text-pj-muted hover:bg-pj-hover hover:text-pj-fg"
          aria-label={t('projects.actions.menuNamed', { name: project.name })}
        >
          <MoreHorizontal size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <ProjectMenuItems project={project} onAction={onAction} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const deleteItemClassName =
  'flex items-center gap-2.5 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer'

/** Archived projects keep every action; only the archive item turns into restore. */
function ProjectMenuItems({ project, onAction }: { project: Project; onAction: ProjectActionHandler }) {
  const { t } = useTranslation()
  return (
    <>
      <DropdownMenuItem onClick={() => onAction('edit', project)} className="flex items-center gap-2.5 cursor-pointer">
        <SquarePen size={14} />
        <span>{t('projects.actions.edit')}</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {project.status === 'RUNNING' ? (
        <DropdownMenuItem
          onClick={() => onAction('toggleStatus', project)}
          className="flex items-center gap-2.5 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
        >
          <Square size={14} className="fill-current" />
          <span>{t('projects.actions.stop')}</span>
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem
          onClick={() => onAction('toggleStatus', project)}
          className="flex items-center gap-2.5 text-success focus:text-success focus:bg-success/10 cursor-pointer"
        >
          <Play size={14} className="fill-current" />
          <span>{t('projects.actions.start')}</span>
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      {project.publishedAt && (
        <DropdownMenuItem asChild className="flex cursor-pointer items-center gap-2.5">
          {project.runtimePort ? (
            <a href={runtimePublicUrl(project)} target="_blank" rel="noopener noreferrer">
              <SquareArrowOutUpRight size={14} />
              <span>{t('projects.actions.openPublished')}</span>
            </a>
          ) : (
            <Link reloadDocument to={paths.runtime(project.id)}>
              <SquareArrowOutUpRight size={14} />
              <span>{t('projects.actions.openPublished')}</span>
            </Link>
          )}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem
        onClick={() => onAction('publish', project)}
        className="flex items-center gap-2.5 cursor-pointer"
      >
        <Upload size={14} />
        <span>{t('projects.actions.publish')}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onAction('releases', project)}
        className="flex items-center gap-2.5 cursor-pointer"
      >
        <History size={14} />
        <span>{t('projects.actions.releases')}</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {project.archivedAt ? (
        <DropdownMenuItem
          onClick={() => onAction('restore', project)}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <ArchiveRestore size={14} />
          <span>{t('projects.actions.restore')}</span>
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem
          onClick={() => onAction('archive', project)}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <Archive size={14} />
          <span>{t('projects.actions.archive')}</span>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => onAction('delete', project)} className={deleteItemClassName}>
        <Trash2 size={14} />
        <span>{t('projects.actions.delete')}</span>
      </DropdownMenuItem>
    </>
  )
}
