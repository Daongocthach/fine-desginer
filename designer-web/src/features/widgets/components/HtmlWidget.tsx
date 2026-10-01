import { useTranslation } from 'react-i18next'

/** Shown until an HTML template is linked to the widget. */
export function HtmlWidget() {
  const { t } = useTranslation()
  return <p className="p-3 text-xs text-muted-foreground">{t('widgets.selectHtmlTemplate')}</p>
}
