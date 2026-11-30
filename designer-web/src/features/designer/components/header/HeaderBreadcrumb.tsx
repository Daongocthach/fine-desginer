import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FineLogo } from '@/common/components/FineLogo'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/utils/cn'

export type HeaderSaveTone = 'saved' | 'saving' | 'failed' | 'readOnly'

interface HeaderBreadcrumbProps {
  projectName?: string
  screenName?: string
  saveTone: HeaderSaveTone
  saveLabel: string
}

const SAVE_DOT_CLASS: Record<HeaderSaveTone, string> = {
  saved: 'bg-success',
  saving: 'bg-warning animate-pulse',
  failed: 'bg-destructive',
  readOnly: 'bg-muted-foreground/50',
}

/** Brand, then "Projects / ● project / screen". The dot shows the save state. */
export function HeaderBreadcrumb({ projectName, screenName, saveTone, saveLabel }: HeaderBreadcrumbProps) {
  const { t } = useTranslation()
  const screenLabel = screenName ?? t('designerHeader.untitledScreen')

  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link
        to={ROUTES.projects}
        aria-label={t('designerHeader.backToProjects')}
        className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FineLogo size={30} />
        <span className="text-base font-semibold tracking-tight text-foreground max-lg:hidden">FineDesign</span>
      </Link>
      <Separator orientation="vertical" className="h-5 max-md:hidden" />
      <nav aria-label={t('designerHeader.breadcrumb')} className="flex min-w-0 items-center gap-2 text-sm">
        <Link
          to={ROUTES.projects}
          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground max-md:hidden"
        >
          {t('nav.projects')}
        </Link>
        <span aria-hidden="true" className="text-muted-foreground/60 max-md:hidden">
          /
        </span>
        <SimpleTooltip content={saveLabel}>
          <span className="flex min-w-0 items-center gap-2" role="status" aria-label={saveLabel}>
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SAVE_DOT_CLASS[saveTone])} />
            <span className="truncate font-semibold text-foreground max-md:hidden">{projectName}</span>
          </span>
        </SimpleTooltip>
        <span aria-hidden="true" className="text-muted-foreground/60 max-md:hidden">
          /
        </span>
        <span className="min-w-12 truncate text-muted-foreground max-md:font-semibold max-md:text-foreground">
          {screenLabel}
        </span>
      </nav>
    </div>
  )
}
