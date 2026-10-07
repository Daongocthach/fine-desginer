import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { RouteFallback } from '@/common/components/feedback'
import { paths, ROUTES } from '@/constants/routes'
import { useDesignerPreferences } from '@/features/designer/stores/designer-preferences.store'
import { readReturnScreenId } from '@/features/designer/utils/project-nav.utils'

/**
 * Database connections live in the designer's left sidebar now. This route is
 * kept for old links: it opens the sidebar's Database panel and moves on to the
 * designer (the screen the user came from, or the project's startup screen).
 */
function ProjectDatabaseRedirect({ projectId }: { projectId: string }) {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const { setPreference } = useDesignerPreferences.getState()
    setPreference('leftSidebarTab', 'database')
    setPreference('leftSidebarOpen', true)

    const returnScreenId = readReturnScreenId(location.state, projectId)
    navigate(returnScreenId ? paths.designer(returnScreenId) : paths.project(projectId), { replace: true })
  }, [location.state, navigate, projectId])

  return <RouteFallback />
}

export default function ProjectDatabasePage() {
  const { projectId } = useParams<{ projectId: string }>()

  if (!projectId) {
    return <Navigate to={ROUTES.projects} replace />
  }

  return <ProjectDatabaseRedirect key={projectId} projectId={projectId} />
}
