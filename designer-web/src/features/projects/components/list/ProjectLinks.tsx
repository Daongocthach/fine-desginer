import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { paths } from '@/constants/routes'
import type { Project } from '../../types'
import { projectEntryPath } from '../../utils/project-list.utils'
import { formatRuntimeHostPort, runtimePublicUrl } from '../../utils/runtime-port.utils'

interface ProjectDesignerLinkProps {
  project: Project
  /** Without designer access the content is shown without a link. */
  enabled: boolean
  className?: string
  title?: string
  children: ReactNode
}

export function ProjectDesignerLink({ project, enabled, className, title, children }: ProjectDesignerLinkProps) {
  if (!enabled) return <span className={className}>{children}</span>
  return (
    <SimpleTooltip content={title}>
      <Link to={projectEntryPath(project)} className={className}>
        {children}
      </Link>
    </SimpleTooltip>
  )
}

/** Operators only open the published runtime, in a new tab. */
export function OperatorRuntimeLink({ project }: { project: Project }) {
  const { t } = useTranslation()
  const hostPort = formatRuntimeHostPort(project)
  const baseLabel = project.publishedAt
    ? t('projects.actions.openPublishedNamed', { name: project.name })
    : t('projects.actions.notPublishedNamed', { name: project.name })
  const label = hostPort && project.publishedAt ? `${baseLabel} (${hostPort})` : baseLabel

  if (!project.publishedAt) {
    return (
      <SimpleTooltip content={baseLabel}>
        {/* Disabled buttons get no pointer events, so the wrapper is the tooltip trigger. */}
        <span tabIndex={0} className="inline-flex">
          <Button type="button" variant="ghost" size="icon" disabled aria-label={baseLabel}>
            <ExternalLink size={15} />
          </Button>
        </span>
      </SimpleTooltip>
    )
  }

  if (project.runtimePort) {
    return (
      <SimpleTooltip content={label}>
        <Button asChild type="button" variant="ghost" size="sm" className="gap-1.5 font-mono text-xs">
          <a
            href={runtimePublicUrl(project)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
          >
            <ExternalLink size={15} />
            <span>{hostPort}</span>
          </a>
        </Button>
      </SimpleTooltip>
    )
  }

  return (
    <SimpleTooltip content={label}>
      <Button asChild type="button" variant="ghost" size="icon">
        <Link to={paths.runtime(project.id)} target="_blank" rel="noreferrer" aria-label={label}>
          <ExternalLink size={15} />
        </Link>
      </Button>
    </SimpleTooltip>
  )
}
