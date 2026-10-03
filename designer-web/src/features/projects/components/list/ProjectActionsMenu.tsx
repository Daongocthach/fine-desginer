import { Link } from 'react-router-dom'
import { Activity, Eye, History, MoreHorizontal, Pencil, Play, Square, Trash2, Upload, UserCog } from 'lucide-react'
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
          className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          aria-label={t('projects.actions.menuNamed', { name: project.name })}
        >
          <MoreHorizontal size={17} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild className="flex cursor-pointer items-center gap-2.5 text-cyan-600 dark:text-cyan-400">
          <Link to={`/projects/${project.id}/dashboard`}>
            <Activity size={14} />
            <span>Live Dashboard</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onAction('members', project)}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <UserCog size={14} />
          <span>{t('projects.actions.members')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onAction('edit', project)}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <Pencil size={14} />
          <span>{t('projects.actions.edit')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {project.status === 'RUNNING' ? (
          <DropdownMenuItem
            onClick={() => onAction('toggleStatus', project)}
            className="flex items-center gap-2.5 text-amber-600 focus:text-amber-700 focus:bg-amber-50 dark:text-amber-400 dark:focus:text-amber-300 dark:focus:bg-amber-950/40 cursor-pointer"
          >
            <Square size={14} className="fill-current" />
            <span>{t('projects.actions.stop')}</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            onClick={() => onAction('toggleStatus', project)}
            className="flex items-center gap-2.5 text-emerald-600 focus:text-emerald-700 focus:bg-emerald-50 dark:text-emerald-400 dark:focus:text-emerald-300 dark:focus:bg-emerald-950/40 cursor-pointer"
          >
            <Play size={14} className="fill-current" />
            <span>{t('projects.actions.start')}</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {project.publishedAt && (
          <DropdownMenuItem asChild className="flex cursor-pointer items-center gap-2.5">
            <Link reloadDocument to={paths.runtime(project.id)}>
              <Eye size={14} />
              <span>{t('projects.actions.openPublished')}</span>
            </Link>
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
        <DropdownMenuItem
          onClick={() => onAction('delete', project)}
          className="flex items-center gap-2.5 text-rose-600 focus:text-rose-700 focus:bg-rose-50 dark:text-rose-400 dark:focus:text-rose-300 dark:focus:bg-rose-950/40 cursor-pointer"
        >
          <Trash2 size={14} className="text-rose-600 dark:text-rose-400" />
          <span>{t('projects.actions.delete')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
