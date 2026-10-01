import { useTranslation } from 'react-i18next'
import { FeedbackForm } from '@/features/settings/components/feedback/FeedbackForm'
import { FeedbackTipsCard, SupportChannelsCard } from '@/features/settings/components/feedback/FeedbackSidebar'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'

export default function FeedbackPage() {
  const { t } = useTranslation()

  return (
    <SettingsSubpageLayout title={t('settings.feedback.title')} subtitle={t('settings.feedback.subtitle')}>
      <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <FeedbackForm />
        <aside className="space-y-5" aria-label={t('settings.feedback.channelsTitle')}>
          <SupportChannelsCard />
          <FeedbackTipsCard />
        </aside>
      </div>
    </SettingsSubpageLayout>
  )
}
