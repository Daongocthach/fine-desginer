import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Monitor } from 'lucide-react'
import { FineLogo } from '@/common/components/FineLogo'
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

const SAVE_DOT_CLASS: Record<HeaderSaveTone, string> = {
  saved: 'bg-success',
  saving: 'bg-warning',
  failed: 'bg-destructive',
  readOnly: 'bg-muted-foreground',
}

/**
 * Zalo-style conversation title: a round screen avatar, the screen name in bold and the
 * project name underneath; a dot on the avatar shows the save state. Without a project the brand leads the bar.
 */
export function HeaderBreadcrumb({ projectName, screenName, saveTone, saveLabel, hideBrand }: HeaderBreadcrumbProps) {
  const { t } = useTranslation()
  const screenLabel = screenName ?? t('designerHeader.untitledScreen')

  return (
    <div className="flex min-w-0 items-center gap-3">
      {!hideBrand && (
        <Link
          to={ROUTES.projects}
          aria-label={t('designerHeader.backToProjects')}
          className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FineLogo size={30} />
          <span className="text-lg font-semibold tracking-tight text-foreground max-lg:hidden">
            Fine<span className="text-primary">Design</span>
          </span>
        </Link>
      )}
      <SimpleTooltip content={saveLabel}>
        <div
          role="status"
          aria-label={saveLabel}
          data-save-tone={saveTone}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary max-md:hidden"
        >
          <Monitor size={18} aria-hidden="true" />
          <span
            aria-hidden="true"
            className={cn('absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-card', SAVE_DOT_CLASS[saveTone])}
          />
        </div>
      </SimpleTooltip>
      <nav aria-label={t('designerHeader.breadcrumb')} className="flex min-w-0 flex-col justify-center leading-tight">
        <span className="truncate text-base font-semibold text-foreground">{screenLabel}</span>
        <Link
          to={ROUTES.projects}
          className="min-w-0 self-start truncate rounded-sm text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
        >
          {projectName}
        </Link>
      </nav>
    </div>
  )
}
