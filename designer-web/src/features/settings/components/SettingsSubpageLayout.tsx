import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { DashboardLayout } from '@/layouts/DashboardLayout'

interface SettingsSubpageLayoutProps {
  title: string
  subtitle?: ReactNode
  /** Page actions shown after the back button. */
  actions?: ReactNode
  children: ReactNode
}

/** Layout of the pages opened from Settings: breadcrumb below Settings and a way back to it. */
export function SettingsSubpageLayout({ title, subtitle, actions, children }: SettingsSubpageLayoutProps) {
  const { t } = useTranslation()

  return (
    <DashboardLayout
      title={title}
      subtitle={subtitle}
      breadcrumb={`${t('settings.breadcrumb')} > ${title}`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={ROUTES.settings}>
              <ArrowLeft size={16} aria-hidden="true" /> {t('settings.backToSettings')}
            </Link>
          </Button>
          {actions}
        </div>
      }
    >
      {children}
    </DashboardLayout>
  )
}
