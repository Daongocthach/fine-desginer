import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { APP_BUILD_DATE, APP_VERSION } from '@/constants/app.constants'
import { cn } from '@/utils/cn'

/** Sidebar footer line: current app version and the date this build was made. */
export function AppVersionInfo({ collapsed = false }: { collapsed?: boolean }) {
  const { t, i18n } = useTranslation()
  const version = `v${APP_VERSION}`
  const date = APP_BUILD_DATE
    ? new Date(APP_BUILD_DATE).toLocaleDateString(i18n.language, { day: '2-digit', month: '2-digit', year: 'numeric' })
    : ''
  const full = [t('nav.appVersion', { version }), date && t('nav.updatedOn', { date })].filter(Boolean).join(' · ')

  return (
    <SimpleTooltip content={collapsed ? full : undefined} side="right">
      <div
        className={cn(
          'px-3 pb-2 text-2xs leading-tight text-muted-foreground',
          collapsed && 'md:px-0 md:text-center',
        )}
      >
        <span className={cn(collapsed && 'md:hidden')}>{full}</span>
        <span className={cn('hidden', collapsed && 'md:inline')}>{version}</span>
      </div>
    </SimpleTooltip>
  )
}
