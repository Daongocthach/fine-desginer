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
  hideBrand?: boolean
}

/** Brand, then "Projects / project / screen". Hovering the project name shows the save state. */
export function HeaderBreadcrumb({ projectName, screenName, saveTone, saveLabel, hideBrand }: HeaderBreadcrumbProps) {
  const { t } = useTranslation()
  const screenLabel = screenName ?? t('designerHeader.untitledScreen')

  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link
        to={ROUTES.projects}
        aria-label={t('designerHeader.backToProjects')}
        className={cn(
          'flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring',
          hideBrand && 'max-md:hidden',
        )}
      >
        {/* The activity bar carries the logo; the header keeps the wordmark. */}
        {!hideBrand && <FineLogo size={30} />}
        <span className={cn('text-lg font-semibold tracking-tight text-foreground', !hideBrand && 'max-lg:hidden')}>
          Fine<span className="text-primary">Design</span>
        </span>
      </Link>
      <Separator orientation="vertical" className="h-5 max-md:hidden" />
      <nav aria-label={t('designerHeader.breadcrumb')} className="flex min-w-0 items-center gap-2 text-sm">
        <Link
          to={ROUTES.projects}
          className="shrink-0 rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
        >
          {t('nav.projects')}
        </Link>
        <span aria-hidden="true" className="text-muted-foreground/60 max-md:hidden">
          /
        </span>
        <SimpleTooltip content={saveLabel}>
          <span
            className="min-w-0 truncate font-medium text-foreground max-md:hidden"
            role="status"
            aria-label={saveLabel}
            data-save-tone={saveTone}
          >
            {projectName}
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
