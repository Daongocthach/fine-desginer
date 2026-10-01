import { useTranslation } from 'react-i18next'
import { LEGAL_DOCUMENTS, LEGAL_LAST_UPDATED } from '@/features/settings/content/legal.content'
import { LegalDocumentView } from '@/features/settings/components/legal/LegalDocumentView'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import type { LegalDocumentKey } from '@/features/settings/types/support-content.types'
import { pickLocalized } from '@/features/settings/utils/localized-content'

/** Terms of service or privacy policy, in the current UI language. */
export default function LegalDocumentPage({ documentKey }: { documentKey: LegalDocumentKey }) {
  const { t, i18n } = useTranslation()
  const content = pickLocalized(LEGAL_DOCUMENTS[documentKey], i18n.language)

  return (
    <SettingsSubpageLayout
      title={t(`settings.${documentKey}.title`)}
      subtitle={t(`settings.${documentKey}.description`)}
    >
      <LegalDocumentView documentKey={documentKey} content={content} lastUpdated={LEGAL_LAST_UPDATED} />
    </SettingsSubpageLayout>
  )
}
