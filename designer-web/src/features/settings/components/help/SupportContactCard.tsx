import { Link } from 'react-router-dom'
import { MessageCircleMore, MonitorSmartphone, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { ROUTES } from '@/constants/routes'

/** Points to the feedback form, with device details at hand for support. */
export function SupportContactCard() {
  const { t } = useTranslation()

  return (
    <Card className="flex min-w-0 flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span
        aria-hidden="true"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500"
      >
        <MessageCircleMore size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold text-foreground">{t('settings.helpCenter.contactTitle')}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{t('settings.helpCenter.contactDescription')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to={ROUTES.deviceInfo}>
            <MonitorSmartphone size={16} aria-hidden="true" /> {t('settings.deviceInfo.title')}
          </Link>
        </Button>
        <Button asChild>
          <Link to={ROUTES.feedback}>
            <Send size={16} aria-hidden="true" /> {t('settings.feedback.title')}
          </Link>
        </Button>
      </div>
    </Card>
  )
}
