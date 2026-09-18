import { Navigate, useParams } from 'react-router-dom'

export default function ScreenManagerPage() {
  const { projectId } = useParams<{ projectId: string }>()
  return <Navigate to={projectId ? `/projects/${projectId}` : '/projects'} replace />
}
