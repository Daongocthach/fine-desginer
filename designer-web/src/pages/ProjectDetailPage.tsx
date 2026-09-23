import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { projectsApi } from '@/api/projects.api'
import { screensApi } from '@/api/screens.api'
import { Button } from '@/components/ui/button'

export default function ProjectDetailPage() {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    if (!projectId) {
      navigate('/projects', { replace: true })
      return
    }

    let active = true

    async function routeToDesigner() {
      try {
        const screens = await screensApi.listByProject(projectId!)
        if (!active) return

        if (screens.length > 0) {
          const startup = screens.find((s) => s.isStartup) ?? screens[0]
          navigate(`/designer/${startup.id}`, { replace: true })
          return
        }

        // If project has no screens yet, create a default 'Main' screen
        const project = await projectsApi.get(projectId!)
        if (!active) return

        const newScreen = await screensApi.create({
          projectId: projectId!,
          name: 'Main',
          width: project.screenWidth || 1920,
          height: project.screenHeight || 1080,
          isStartup: true,
        })
        if (!active) return

        navigate(`/designer/${newScreen.id}`, { replace: true })
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : t('projects.openProjectError'))
      }
    }

    void routeToDesigner()

    return () => {
      active = false
    }
  }, [projectId, navigate, t])

  if (error) {
    return (
      <main className="grid h-screen place-items-center bg-slate-50 p-6 dark:bg-[#070d18]">
        <div className="max-w-md text-center">
          <AlertCircle size={40} className="mx-auto mb-3 text-rose-500" />
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('projects.cannotOpenTitle')}</h2>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>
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
    <main className="grid h-screen place-items-center bg-slate-50 dark:bg-[#070d18]">
      <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 size={32} className="animate-spin text-blue-500" />
        <p className="text-xs font-medium">{t('projects.openingDesigner')}</p>
      </div>
    </main>
  )
}
