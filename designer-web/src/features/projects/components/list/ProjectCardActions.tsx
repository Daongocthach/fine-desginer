import { Link } from 'react-router-dom'
import { Activity, Eye, History, Pencil, Play, Square, Trash2, Upload, UserCog } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { paths } from '@/constants/routes'
import type { Project } from '../../types'
import type { ProjectActionHandler } from './project-actions'

const neutralClassName =
  'h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
const publishClassName =
  'h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/40'

/** Icon buttons in the footer of a project card. */
export function ProjectCardActions({ project, onAction }: { project: Project; onAction: ProjectActionHandler }) {
  const { t } = useTranslation()
  const running = project.status === 'RUNNING'
  return (
    <>
      <Button
        asChild
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-cyan-600 hover:bg-cyan-50 hover:text-cyan-700 dark:text-cyan-400 dark:hover:bg-cyan-950/40"
        title="Live Dashboard"
        aria-label="Live Dashboard"
      >
        <Link to={`/projects/${project.id}/dashboard`}>
          <Activity size={14} />
        </Link>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('members', project)}
        className={neutralClassName}
        title={t('projects.actions.members')}
        aria-label={t('projects.actions.membersNamed', { name: project.name })}
      >
        <UserCog size={14} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('edit', project)}
        className={neutralClassName}
        title={t('projects.actions.edit')}
        aria-label={t('projects.actions.editNamed', { name: project.name })}
      >
        <Pencil size={14} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('toggleStatus', project)}
        className={
          running
            ? 'h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:text-amber-300 dark:hover:bg-amber-950/40'
            : 'h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:text-emerald-300 dark:hover:bg-emerald-950/40'
        }
        title={running ? t('projects.actions.stop') : t('projects.actions.start')}
        aria-label={
          running
            ? t('projects.actions.stopNamed', { name: project.name })
            : t('projects.actions.startNamed', { name: project.name })
        }
      >
        {running ? <Square size={14} className="fill-current" /> : <Play size={14} className="fill-current" />}
      </Button>
      {project.publishedAt && (
        <Button
          asChild
          type="button"
          variant="ghost"
          size="icon"
          className={publishClassName}
          title={t('projects.actions.openPublished')}
        >
          <Link
            reloadDocument
            to={paths.runtime(project.id)}
            aria-label={t('projects.actions.openPublishedNamed', { name: project.name })}
          >
            <Eye size={14} />
          </Link>
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('publish', project)}
        className={publishClassName}
        title={t('projects.actions.publish')}
        aria-label={t('projects.actions.publishNamed', { name: project.name })}
      >
        <Upload size={14} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('releases', project)}
        className={neutralClassName}
        title={t('projects.actions.releases')}
        aria-label={t('projects.actions.releasesNamed', { name: project.name })}
      >
        <History size={14} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onAction('delete', project)}
        className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-950/40"
        title={t('projects.actions.delete')}
        aria-label={t('projects.actions.deleteNamed', { name: project.name })}
      >
        <Trash2 size={14} className="text-rose-600 dark:text-rose-400" />
      </Button>
    </>
  )
}
