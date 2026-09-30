import { useTranslation } from 'react-i18next'

export default function ActionPanel() {
  const { t } = useTranslation()
  return (
    <div className="binding-info">
      <strong>{t('designer.properties.actions')}</strong>
      <p>{t('designer.actionsPanel.notConfigured')}</p>
    </div>
  )
}
