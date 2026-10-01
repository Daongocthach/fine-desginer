import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { paths } from '@/constants/routes'
import type { Project } from '../../types'
import { projectEntryPath } from '../../utils/project-list.utils'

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
    <Link to={projectEntryPath(project)} className={className} title={title}>
      {children}
    </Link>
  )
}

/** Operators only open the published runtime, in a new tab. */
export function OperatorRuntimeLink({ project }: { project: Project }) {
  const { t } = useTranslation()
  const label = project.publishedAt
    ? t('projects.actions.openPublishedNamed', { name: project.name })
    : t('projects.actions.notPublishedNamed', { name: project.name })
  if (!project.publishedAt) {
    return (
      <Button type="button" variant="ghost" size="icon" disabled aria-label={label} title={label}>
        <ExternalLink size={15} />
      </Button>
    )
  }
  return (
    <Button asChild type="button" variant="ghost" size="icon" title={label}>
      <Link to={paths.runtime(project.id)} target="_blank" rel="noreferrer" aria-label={label}>
        <ExternalLink size={15} />
      </Link>
    </Button>
  )
}
