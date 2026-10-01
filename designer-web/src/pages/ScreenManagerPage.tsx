import { Navigate, useParams } from 'react-router-dom'
import { paths, ROUTES } from '@/constants/routes'

/** Legacy screen manager URL; screens are managed inside the designer now. */
export default function ScreenManagerPage() {
  const { projectId } = useParams<{ projectId: string }>()
  return <Navigate to={projectId ? paths.project(projectId) : ROUTES.projects} replace />
}
