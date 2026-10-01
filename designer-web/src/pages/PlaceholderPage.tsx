import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  Construction,
  FileCode,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { DashboardLayout } from '@/layouts/DashboardLayout'

export type PlaceholderPageKey =
  'dashboard' | 'users' | 'roles' | 'api-docs' | 'system-health' | 'audit-logs' | 'settings'

interface PlaceholderPageProps {
  pageKey: PlaceholderPageKey
}

/** Icon and translation keys (`placeholder.pages.<key>`) of each page that is still under construction. */
const PAGE_CONFIG: Record<
  PlaceholderPageKey,
  { i18nKey: string; section: 'overview' | 'administration' | 'system'; icon: LucideIcon }
> = {
  dashboard: { i18nKey: 'dashboard', section: 'overview', icon: LayoutDashboard },
  users: { i18nKey: 'users', section: 'administration', icon: Users },
  roles: { i18nKey: 'roles', section: 'administration', icon: ShieldCheck },
  'api-docs': { i18nKey: 'apiDocs', section: 'system', icon: FileCode },
  'system-health': { i18nKey: 'systemHealth', section: 'system', icon: Activity },
  'audit-logs': { i18nKey: 'auditLogs', section: 'system', icon: ClipboardList },
  settings: { i18nKey: 'settings', section: 'system', icon: Settings },
}

export default function PlaceholderPage({ pageKey }: PlaceholderPageProps) {
  const { t } = useTranslation()
  const config = PAGE_CONFIG[pageKey]
  const PageIcon = config?.icon ?? Construction
  const title = config ? t(`placeholder.pages.${config.i18nKey}.title`) : t('placeholder.fallbackTitle')
  const description = config
    ? t(`placeholder.pages.${config.i18nKey}.description`)
    : t('placeholder.fallbackDescription')
  const section = t(`placeholder.sections.${config?.section ?? 'system'}`)

  return (
    <DashboardLayout
      title={title}
      breadcrumb={`${section} > ${title}`}
      action={
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.projects}>
            <ArrowLeft size={16} /> {t('placeholder.backToProjects')}
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col items-center justify-center min-h-[460px] p-8 text-center bg-card border border-border rounded-xl shadow-xs">
        <div className="w-16 h-16 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mb-5 shadow-sm">
          <PageIcon size={32} aria-hidden="true" />
        </div>
        <Badge variant="info" className="gap-1.5 py-1 px-3 mb-3">
          <Construction size={13} aria-hidden="true" />
          <span>{t('common.underConstruction')}</span>
        </Badge>
        <h2 className="text-2xl font-bold text-foreground mb-2">{title}</h2>
        <p className="max-w-md text-sm text-muted-foreground leading-relaxed mb-6">{description}</p>
        <Button asChild size="default">
          <Link to={ROUTES.projects}>{t('placeholder.viewProjects')}</Link>
        </Button>
      </div>
    </DashboardLayout>
  )
}
