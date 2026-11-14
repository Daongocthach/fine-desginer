import { useTranslation } from 'react-i18next'
import { safeWebViewUrl, webViewSandbox } from '../utils/web-view.utils'

/**
 * HTML widget in `url` mode: a web page in a sandboxed frame. Only http(s)
 * URLs load. On the design canvas the frame ignores the pointer so the widget
 * can still be selected and moved.
 */
export function WebViewWidget({
  url,
  allowScripts,
  runtime,
  title,
}: {
  url: unknown
  allowScripts?: unknown
  runtime?: boolean
  title?: string
}) {
  const { t } = useTranslation()
  const safe = safeWebViewUrl(url)
  if (!safe) {
    const filled = typeof url === 'string' && url.trim() !== ''
    return (
      <p className="p-3 text-xs text-muted-foreground">
        {t(filled ? 'widgets.webView.invalidUrl' : 'widgets.webView.noUrl')}
      </p>
    )
  }
  return (
    <iframe
      key={safe}
      src={safe}
      title={title || t('widgets.webView.frameTitle')}
      sandbox={webViewSandbox(allowScripts)}
      referrerPolicy="no-referrer"
      loading="lazy"
      className={
        runtime ? 'h-full w-full border-0 bg-background' : 'pointer-events-none h-full w-full border-0 bg-background'
      }
    />
  )
}
