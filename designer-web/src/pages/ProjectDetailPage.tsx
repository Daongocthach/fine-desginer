import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useProject } from '@/features/projects/use-projects'
import { useProjectScreens, useScreenMutations } from '@/features/screens/use-screens'

export default function ProjectDetailPage() {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const started = useRef(false)
  const projectQuery = useProject(projectId)
  const screensQuery = useProjectScreens(projectId)
  const { create } = useScreenMutations()

  useEffect(() => {
    if (!projectId) {
      navigate('/projects', { replace: true })
      return
    }

    if (screensQuery.error || projectQuery.error) return
    if (!screensQuery.data || !projectQuery.data || started.current) return

    const screens = screensQuery.data
    if (screens.length > 0) {
      started.current = true
      const startup = screens.find((screen) => screen.isStartup) ?? screens[0]
      navigate(`/designer/${startup.id}`, { replace: true })
      return
    }

    started.current = true
    create
      .mutateAsync({
        projectId,
        name: 'Main',
        width: projectQuery.data.screenWidth || 1920,
        height: projectQuery.data.screenHeight || 1080,
        isStartup: true,
      })
      .then((screen) => navigate(`/designer/${screen.id}`, { replace: true }))
      .catch((requestError) => {
        started.current = false
        setError(requestError instanceof Error ? requestError.message : t('projects.openProjectError'))
      })
  }, [create, navigate, projectId, projectQuery.data, projectQuery.error, screensQuery.data, screensQuery.error, t])

  const queryError = screensQuery.error ?? projectQuery.error
  const displayError =
    error || (queryError instanceof Error ? queryError.message : queryError ? t('projects.openProjectError') : '')

  if (displayError) {
    return (
      <main className="grid h-screen h-dvh place-items-center bg-slate-50 p-6 dark:bg-[#070d18]">
        <div className="max-w-md text-center">
          <AlertCircle size={40} className="mx-auto mb-3 text-rose-500" />
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {t('projects.cannotOpenTitle')}
          </h2>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{displayError}</p>
          <Button asChild size="sm" variant="outline" className="mt-4 gap-2">
            <Link to="/projects">
              <ArrowLeft size={14} /> {t('projects.backToProjects')}
            </Link>
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="grid h-screen h-dvh place-items-center bg-slate-50 dark:bg-[#070d18]">
      <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 size={32} className="animate-spin text-blue-500" />
        <p className="text-xs font-medium">{t('projects.openingDesigner')}</p>
      </div>
    </main>
  )
}
