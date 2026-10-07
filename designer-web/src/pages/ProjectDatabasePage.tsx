import { useRef } from 'react'
import { usePrefetchQuery } from '@tanstack/react-query'
import { databaseConnectionsOptions } from '@/features/database-connections/hooks/useDatabaseConnections'
import { DATABASE_CONNECTIONS_PAGE_SIZE } from '@/features/database-connections/constants'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { LoadingState } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { paths, ROUTES } from '@/constants/routes'
import { DatabaseConnectionsView } from '@/features/database-connections/components/DatabaseConnectionsView'
import { getDatabaseConnectionErrorMessage } from '@/features/database-connections/utils/database-connection-errors'
import { ProjectNavRail } from '@/features/designer/components/sidebar/ProjectNavRail'
import { ProjectNavItemId } from '@/features/designer/constants/project-nav.constants'
import { readReturnScreenId } from '@/features/designer/utils/project-nav.utils'
import { useProject } from '@/features/projects/hooks'
import { useDesignerPreferences } from '@/features/designer/stores/designer-preferences.store'

function ProjectDatabaseScreen({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()

  // Start the list request alongside project metadata, before the view mounts.
  usePrefetchQuery(
    databaseConnectionsOptions(projectId, {
      offset: 0,
      limit: DATABASE_CONNECTIONS_PAGE_SIZE,
    }),
  )
  const projectQuery = useProject(projectId)
  const project = projectQuery.data ?? null

  const returnScreenIdRef = useRef(readReturnScreenId(location.state, projectId))

  const handleSelectNav = (id: ProjectNavItemId) => {
    if (id === 'database') return

    const target = returnScreenIdRef.current ? paths.designer(returnScreenIdRef.current) : paths.project(projectId)

    if (id === 'tags' || id === 'languages' || id === 'access') {
      useDesignerPreferences.getState().setPreference('leftSidebarOpen', true)
      navigate(target, { state: { projectPanel: id } })
    } else {
      useDesignerPreferences.getState().setPreference('leftSidebarTab', id)
      useDesignerPreferences.getState().setPreference('leftSidebarOpen', true)
      navigate(target)
    }
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <ProjectNavRail isItemActive={(id) => id === 'database'} onSelect={handleSelectNav} />

      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6 space-y-4">
        {/* Back Link & Project Header */}
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm" className="gap-1.5 -ml-2">
            <Link to={ROUTES.projects}>
              <ArrowLeft className="size-4" />
              <span>{t('projects.backToProjects')}</span>
            </Link>
          </Button>
          {project && <span className="text-sm font-medium text-muted-foreground border-l pl-3">{project.name}</span>}
        </div>

        {projectQuery.isLoading ? (
          <LoadingState message={t('databaseConnections.loading')} />
        ) : projectQuery.isError ? (
          <div role="alert" className="space-y-3 p-4 border rounded-lg bg-card">
            <p className="text-sm text-destructive">
              {getDatabaseConnectionErrorMessage(t, projectQuery.error, 'databaseConnections.loadError')}
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to={ROUTES.projects}>{t('projects.backToProjects')}</Link>
            </Button>
          </div>
        ) : (
          <DatabaseConnectionsView projectId={projectId} canManage={project?.accessPermission === 'ADMIN'} />
        )}
      </main>
    </div>
  )
}

export default function ProjectDatabasePage() {
  const { projectId } = useParams<{ projectId: string }>()

  if (!projectId) {
    return <Navigate to={ROUTES.projects} replace />
  }

  return <ProjectDatabaseScreen key={projectId} projectId={projectId} />
}
