import { Link } from 'react-router-dom'
import { ArrowLeft, FileQuestion } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card, CardContent } from '@/common/components/ui/card'
import { Separator } from '@/common/components/ui/separator'
import { ROUTES } from '@/constants/routes'

export default function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <main className="relative grid min-h-screen min-h-dvh place-items-center overflow-hidden bg-background px-4 py-12 text-foreground sm:px-6 pt-[max(3rem,calc(3rem+env(safe-area-inset-top,0px)))] pb-[max(3rem,calc(3rem+env(safe-area-inset-bottom,0px)))]">
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 right-0 h-72 w-72 translate-x-1/3 translate-y-1/3 rounded-full bg-primary/5 blur-3xl"
      />
      <Card className="relative w-full max-w-md overflow-hidden border-border/80 p-6 text-center shadow-xl shadow-black/5 dark:shadow-black/20">
        <CardContent className="p-0">
          <div className="mx-auto mb-5 grid size-16 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
            <FileQuestion aria-hidden="true" className="size-8" strokeWidth={1.8} />
          </div>
          <div className="mb-2 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            <Separator className="w-6 bg-primary/40" />
            {t('notFound.code')}
            <Separator className="w-6 bg-primary/40" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">{t('notFound.title')}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground leading-relaxed">
            {t('notFound.description')}
          </p>
          <div className="mt-6 flex justify-center">
            <Button asChild size="default" className="gap-2">
              <Link to={ROUTES.projects}>
                <ArrowLeft size={16} /> {t('notFound.backToProjects')}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
