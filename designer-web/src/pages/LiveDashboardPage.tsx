import { ArrowLeft, Play, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/common/components/ui/button'
import { paths, ROUTES } from '@/constants/routes'
import { useProject } from '@/features/projects/hooks'
import { useProjectScreens } from '@/features/screens/hooks'
import { OpcUaDashboardWidget } from '@/features/widgets/components/OpcUaDashboardWidget'

export default function LiveDashboardPage() {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const projectQuery = useProject(projectId)
  const screensQuery = useProjectScreens(projectId)
  const project = projectQuery.data
  const startupScreen = screensQuery.data?.find((s) => s.isStartup) ?? screensQuery.data?.[0]

  return (
    <div className="flex h-screen h-dvh max-h-dvh flex-col overflow-hidden bg-background text-foreground">
      {/* Top navigation toolbar */}
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
            <Link to={ROUTES.projects}>
              <ArrowLeft size={14} />
              <span>{t('projects.backToProjects', 'Dự án')}</span>
            </Link>
          </Button>
          <span className="text-muted-foreground/70">/</span>
          <span className="font-semibold text-foreground">{project?.name ?? 'OPC UA Live Dashboard'}</span>
          <span className="rounded bg-muted px-2 py-0.5 font-mono text-3xs text-muted-foreground">
            {project?.code ?? 'PRJ-OPCUA-1000'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {startupScreen && (
            <>
              <Button asChild variant="outline" size="xs">
                <Link to={paths.designer(startupScreen.id)}>
                  <span>Designer</span>
                </Link>
              </Button>
              <Button asChild variant="outline" size="xs">
                <Link to={paths.preview(startupScreen.id)}>
                  <ExternalLink size={12} aria-hidden="true" />
                  <span>Preview</span>
                </Link>
              </Button>
            </>
          )}
          {projectId && (
            <Button asChild variant="default" size="xs">
              <Link reloadDocument to={paths.runtime(projectId)}>
                <Play size={12} aria-hidden="true" />
                <span>Runtime</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Main Live Dashboard */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <OpcUaDashboardWidget standaloneProjectId={projectId} />
      </div>
    </div>
  )
}
