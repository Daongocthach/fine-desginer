import { Link } from 'react-router-dom'
import { LifeBuoy, Lightbulb, Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { SUPPORT_EMAIL } from '@/constants/app.constants'
import { ROUTES } from '@/constants/routes'

const FEEDBACK_TIPS = ['steps', 'expected', 'screenshot', 'privacy'] as const

/** Where feedback goes, and other ways to find help. */
export function SupportChannelsCard() {
  const { t } = useTranslation()

  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-sm font-semibold text-foreground">{t('settings.feedback.channelsTitle')}</h2>
      <div className="flex items-start gap-3">
        <Mail size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t('settings.feedback.emailLabel')}</p>
          {SUPPORT_EMAIL ? (
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>
          ) : (
            <p className="text-sm text-foreground">{t('settings.feedback.emailNotConfigured')}</p>
          )}
        </div>
      </div>
      <Button asChild variant="outline" className="w-full">
        <Link to={ROUTES.helpCenter}>
          <LifeBuoy size={16} aria-hidden="true" /> {t('settings.feedback.browseHelp')}
        </Link>
      </Button>
    </Card>
  )
}

/** What makes feedback actionable. */
export function FeedbackTipsCard() {
  const { t } = useTranslation()

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Lightbulb size={16} aria-hidden="true" className="text-amber-500" />
        {t('settings.feedback.tipsTitle')}
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-5 text-muted-foreground">
        {FEEDBACK_TIPS.map((tip) => (
          <li key={tip}>{t(`settings.feedback.tips.${tip}`)}</li>
        ))}
      </ul>
    </Card>
  )
}
