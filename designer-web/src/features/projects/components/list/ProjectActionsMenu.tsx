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
import { formatRuntimeHostPort, runtimePublicUrl } from '../../utils/runtime-port.utils'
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
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
          aria-label={t('projects.actions.menuNamed', { name: project.name })}
        >
          <MoreHorizontal size={17} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild className="flex cursor-pointer items-center gap-2.5 text-info">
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
            className="flex items-center gap-2.5 text-warning focus:text-warning focus:bg-warning/10 cursor-pointer"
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
          <DropdownMenuItem asChild className="flex cursor-pointer items-center justify-between gap-2.5">
            {project.runtimePort ? (
              <a
                href={runtimePublicUrl(project)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between w-full"
              >
                <span className="flex items-center gap-2.5">
                  <Eye size={14} />
                  <span>{t('projects.actions.openPublished')}</span>
                </span>
                <span className="text-3xs text-muted-foreground font-mono">{formatRuntimeHostPort(project)}</span>
              </a>
            ) : (
              <Link reloadDocument to={paths.runtime(project.id)}>
                <Eye size={14} />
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
        <DropdownMenuItem
          onClick={() => onAction('delete', project)}
          className="flex items-center gap-2.5 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
        >
          <Trash2 size={14} className="text-destructive" />
          <span>{t('projects.actions.delete')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
