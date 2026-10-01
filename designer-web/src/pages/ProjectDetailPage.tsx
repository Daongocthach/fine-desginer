import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { useOpenProjectDesigner } from '@/features/projects/hooks/useOpenProjectDesigner'

/** Redirects to the designer of the project's startup screen. */
export default function ProjectDetailPage() {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const { error } = useOpenProjectDesigner(projectId)

  if (error) {
    return (
      <main className="grid h-screen h-dvh place-items-center bg-slate-50 p-6 dark:bg-[#070d18]">
        <div className="max-w-md text-center">
          <AlertCircle size={40} className="mx-auto mb-3 text-rose-500" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {t('projects.cannotOpenTitle')}
          </h2>
          <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
          <Button asChild size="sm" variant="outline" className="mt-4 gap-2">
            <Link to={ROUTES.projects}>
              <ArrowLeft size={14} /> {t('projects.backToProjects')}
            </Link>
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="grid h-screen h-dvh place-items-center bg-slate-50 dark:bg-[#070d18]">
      <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400" role="status">
        <Loader2 size={32} className="animate-spin text-blue-500" aria-hidden="true" />
        <p className="text-xs font-medium">{t('projects.openingDesigner')}</p>
      </div>
    </main>
  )
}
