import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { WidgetConfig } from '@/features/widgets/types'
import { HTML_SOURCES, htmlSourceOf, safeWebViewUrl, type HtmlSource } from '@/features/widgets/utils/web-view.utils'
import { InspectorToggle } from './InspectorSection'

/** HTML widget source: an HTML template, or a web page (URL) in a sandboxed frame. */
export function HtmlSourceFields({
  config,
  onConfigChange,
}: {
  config: WidgetConfig
  onConfigChange: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  const source = htmlSourceOf(config)
  const url = typeof config.url === 'string' ? config.url : ''
  const invalid = url.trim() !== '' && !safeWebViewUrl(url)
  return (
    <div className="space-y-3">
      <Select value={source} onValueChange={(next) => onConfigChange({ source: next as HtmlSource })}>
        <SelectTrigger label={t('designer.properties.htmlSource')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {HTML_SOURCES.map((item) => (
            <SelectItem key={item} value={item}>
              {t(`designer.properties.htmlSources.${item}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {source === 'url' && (
        <>
          <Input
            key={url}
            label={t('designer.properties.webViewUrl')}
            defaultValue={url}
            placeholder="https://"
            inputMode="url"
            aria-invalid={invalid}
            onBlur={(event) => onConfigChange({ url: event.target.value.trim() })}
            className="h-8 text-xs"
          />
          {invalid && (
            <p role="alert" className="text-2xs text-destructive">
              {t('widgets.webView.invalidUrl')}
            </p>
          )}
          <InspectorToggle
            label={t('designer.properties.webViewAllowScripts')}
            value={config.allowScripts !== false}
            onChange={(allowScripts) => onConfigChange({ allowScripts })}
          />
          <InspectorToggle
            label={t('designer.properties.webViewFullscreenButton')}
            value={config.fullscreenButton === true}
            onChange={(fullscreenButton) => onConfigChange({ fullscreenButton })}
          />
          <p className="text-2xs text-muted-foreground">{t('designer.properties.webViewHint')}</p>
        </>
      )}
    </div>
  )
}
