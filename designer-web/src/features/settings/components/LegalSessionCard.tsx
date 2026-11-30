import { Link } from 'react-router-dom'
import { ChevronRight, FileText, LifeBuoy, LogOut, MessageCircleMore, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { SettingsCard } from './SettingsCard'

const ROW_CLASS =
  'group flex h-auto w-full items-center justify-between gap-3 rounded-none px-5 py-4 text-left font-normal whitespace-normal focus-visible:ring-inset focus-visible:ring-offset-0'

function LinkRow({ to, icon: Icon, title }: { to: string; icon: LucideIcon; title: string }) {
  return (
    <Button asChild variant="ghost" className={`${ROW_CLASS} hover:bg-accent/50`}>
      <Link to={to}>
        <span className="flex min-w-0 items-center gap-3">
          <Icon size={20} className="shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
          <span className="truncate text-pj-body font-medium text-foreground">{title}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-placeholder" />
      </Link>
    </Button>
  )
}

/** Help, feedback, legal documents and sign-out. */
export function LegalSessionCard({ onLogout }: { onLogout: () => void }) {
  const { t } = useTranslation()
  return (
    <SettingsCard title={t('settings.legalSession')}>
      <LinkRow to={ROUTES.helpCenter} icon={LifeBuoy} title={t('settings.helpCenter.title')} />
      <LinkRow to={ROUTES.feedback} icon={MessageCircleMore} title={t('settings.feedback.title')} />
      <LinkRow to={ROUTES.terms} icon={FileText} title={t('settings.terms.title')} />
      <LinkRow to={ROUTES.privacy} icon={ShieldCheck} title={t('settings.privacy.title')} />
      <Button type="button" variant="ghost" className={`${ROW_CLASS} hover:bg-destructive/5`} onClick={onLogout}>
        <span className="flex min-w-0 items-center gap-3">
          <LogOut size={20} className="shrink-0 text-destructive" />
          <span className="min-w-0">
            <span className="block text-pj-body font-medium text-destructive">{t('settings.logout.title')}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{t('settings.logout.description')}</span>
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-placeholder group-hover:text-destructive" />
      </Button>
    </SettingsCard>
  )
}
