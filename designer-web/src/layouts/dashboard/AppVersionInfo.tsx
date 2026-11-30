import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { APP_BUILD_DATE, APP_VERSION } from '@/constants/app.constants'
import { cn } from '@/utils/cn'

function formatBuildDate(language: string) {
  if (!APP_BUILD_DATE) return ''
  const built = new Date(APP_BUILD_DATE)
  if (Number.isNaN(built.getTime())) return ''
  const day = built.toLocaleDateString(language, { day: '2-digit', month: '2-digit', year: 'numeric' })
  const time = built.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day} · ${time}`
}

/** Sidebar footer: app version, then when this build was made (two 11px lines under a hairline). */
export function AppVersionInfo({ collapsed = false }: { collapsed?: boolean }) {
  const { t, i18n } = useTranslation()
  const version = `v${APP_VERSION}`
  const date = formatBuildDate(i18n.language)
  const versionLine = t('nav.appVersion', { version })
  const dateLine = date ? t('nav.updatedOn', { date }) : ''

  return (
    <SimpleTooltip content={collapsed ? [versionLine, dateLine].filter(Boolean).join(' · ') : undefined} side="right">
      <div
        className={cn(
          'flex flex-col gap-0.5 border-t border-border px-2 pt-3 text-2xs leading-tight text-muted-foreground',
          collapsed && 'md:px-0 md:text-center',
        )}
      >
        <span className={cn(collapsed && 'md:hidden')}>{versionLine}</span>
        {dateLine && <span className={cn(collapsed && 'md:hidden')}>{dateLine}</span>}
        <span className={cn('hidden', collapsed && 'md:inline')}>{version}</span>
      </div>
    </SimpleTooltip>
  )
}
