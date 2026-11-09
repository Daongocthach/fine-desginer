import { Link } from 'react-router-dom'
import { Activity, Eye, History, Pencil, Play, Square, Trash2, Upload, UserCog } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import type { Project } from '../../types'
import { formatRuntimeHostPort, runtimePublicUrl } from '../../utils/runtime-port.utils'
import type { ProjectActionHandler } from './project-actions'

const neutralClassName = 'h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-accent'
const publishClassName = 'h-8 w-8 text-primary hover:bg-primary/10 hover:text-primary'

/** Icon buttons in the footer of a project card. */
export function ProjectCardActions({ project, onAction }: { project: Project; onAction: ProjectActionHandler }) {
  const { t } = useTranslation()
  const running = project.status === 'RUNNING'
  return (
    <>
      <SimpleTooltip content="Live Dashboard">
        <Button
          asChild
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-info hover:bg-info/10 hover:text-info"
          aria-label="Live Dashboard"
        >
          <Link to={`/projects/${project.id}/dashboard`}>
            <Activity size={14} />
          </Link>
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('projects.actions.members')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('members', project)}
          className={neutralClassName}
          aria-label={t('projects.actions.membersNamed', { name: project.name })}
        >
          <UserCog size={14} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('projects.actions.edit')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('edit', project)}
          className={neutralClassName}
          aria-label={t('projects.actions.editNamed', { name: project.name })}
        >
          <Pencil size={14} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={running ? t('projects.actions.stop') : t('projects.actions.start')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('toggleStatus', project)}
          className={
            running
              ? 'h-8 w-8 text-warning hover:text-warning hover:bg-warning/10'
              : 'h-8 w-8 text-success hover:text-success hover:bg-success/10'
          }
          aria-label={
            running
              ? t('projects.actions.stopNamed', { name: project.name })
              : t('projects.actions.startNamed', { name: project.name })
          }
        >
          {running ? <Square size={14} className="fill-current" /> : <Play size={14} className="fill-current" />}
        </Button>
      </SimpleTooltip>
      {project.publishedAt && (
        <SimpleTooltip
          content={
            project.runtimePort
              ? `${t('projects.actions.openPublished')} (${formatRuntimeHostPort(project)})`
              : t('projects.actions.openPublished')
          }
        >
          <Button asChild type="button" variant="ghost" size="icon" className={publishClassName}>
            {project.runtimePort ? (
              <a
                href={runtimePublicUrl(project)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={
                  project.runtimePort
                    ? `${t('projects.actions.openPublishedNamed', { name: project.name })} (${formatRuntimeHostPort(project)})`
                    : t('projects.actions.openPublishedNamed', { name: project.name })
                }
              >
                <Eye size={14} />
              </a>
            ) : (
              <Link
                reloadDocument
                to={paths.runtime(project.id)}
                aria-label={t('projects.actions.openPublishedNamed', { name: project.name })}
              >
                <Eye size={14} />
              </Link>
            )}
          </Button>
        </SimpleTooltip>
      )}
      <SimpleTooltip content={t('projects.actions.publish')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('publish', project)}
          className={publishClassName}
          aria-label={t('projects.actions.publishNamed', { name: project.name })}
        >
          <Upload size={14} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('projects.actions.releases')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('releases', project)}
          className={neutralClassName}
          aria-label={t('projects.actions.releasesNamed', { name: project.name })}
        >
          <History size={14} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('projects.actions.delete')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onAction('delete', project)}
          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
          aria-label={t('projects.actions.deleteNamed', { name: project.name })}
        >
          <Trash2 size={14} className="text-destructive" />
        </Button>
      </SimpleTooltip>
    </>
  )
}
