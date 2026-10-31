import { AlertCircle, ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { ROUTES } from '@/constants/routes'
import { useOpenProjectDesigner } from '@/features/projects/hooks/useOpenProjectDesigner'

/** Redirects to the designer of the project's startup screen. */
export default function ProjectDetailPage() {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const { error } = useOpenProjectDesigner(projectId)

  if (error) {
    return (
      <main className="grid h-screen h-dvh place-items-center bg-background p-6">
        <div className="max-w-md text-center">
          <AlertCircle size={40} className="mx-auto mb-3 text-destructive" aria-hidden="true" />
          <h2 className="text-base font-semibold text-foreground">{t('projects.cannotOpenTitle')}</h2>
          <p role="alert" className="mt-1 text-xs text-destructive">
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
    <main className="grid h-screen h-dvh place-items-center bg-background">
      <div className="flex flex-col items-center gap-3 text-muted-foreground" role="status">
        <Spinner size={32} className="size-8 text-primary" />
        <p className="text-xs font-medium">{t('projects.openingDesigner')}</p>
      </div>
    </main>
  )
}
