import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import {
  keptWebViewUrls,
  nextMountedUrls,
  safeWebViewUrl,
  webViewSandbox,
  withLocaleParam,
} from '../utils/web-view.utils'
import { WebViewFullscreen } from './WebViewFullscreen'

/**
 * HTML widget in `url` mode: a web page in a sandboxed frame. Only http(s)
 * URLs load. On the design canvas the frame ignores the pointer so the widget
 * can still be selected and moved.
 *
 * `keepUrls` (set by a script) keeps those pages loaded: one frame per page, only the
 * `url` one shown, so switching back to a page does not reload it (tabs). An empty
 * `url` then shows none of them.
 *
 * `forwardLocale` passes the runtime language to the pages (`?lang=`): a page that is a project
 * runtime then follows the language selector (its frames load again when the language changes).
 */
export function WebViewWidget({
  url,
  allowScripts,
  keepUrls,
  forwardLocale,
  fullscreenButton,
  locale,
  runtime,
  title,
}: {
  url: unknown
  allowScripts?: unknown
  keepUrls?: unknown
  forwardLocale?: unknown
  fullscreenButton?: unknown
  locale?: string
  runtime?: boolean
  title?: string
}) {
  const { t } = useTranslation()
  const lang = forwardLocale === true ? locale : undefined
  const plain = safeWebViewUrl(url)
  const safe = plain && withLocaleParam(plain, lang)
  const kept = keptWebViewUrls(keepUrls)?.map((page) => withLocaleParam(page, lang))
  const wanted = kept && (safe && !kept.includes(safe) ? [...kept, safe] : kept)
  const [mounted, setMounted] = useState<string[]>([])
  const nextMounted = wanted ? nextMountedUrls(mounted, wanted) : mounted
  // Adjusted while rendering (React's "state from props" pattern): the frame order must survive renders.
  if (nextMounted.join('\n') !== mounted.join('\n')) setMounted(nextMounted)
  const fullscreen = runtime === true && fullscreenButton === true && Boolean(safe)
  if (wanted) {
    return (
      <WebViewFullscreen enabled={fullscreen}>
        <div className="relative h-full w-full">
          {nextMounted.map((page) => (
            <iframe
              key={page}
              src={page}
              title={page === safe ? title || t('widgets.webView.frameTitle') : page}
              aria-hidden={page === safe ? undefined : true}
              tabIndex={page === safe ? undefined : -1}
              sandbox={webViewSandbox(allowScripts)}
              referrerPolicy="no-referrer"
              className={cn(
                'absolute inset-0 h-full w-full border-0 bg-background',
                page !== safe && 'invisible',
                (!runtime || page !== safe) && 'pointer-events-none',
              )}
            />
          ))}
        </div>
      </WebViewFullscreen>
    )
  }
  if (!safe) {
    const filled = typeof url === 'string' && url.trim() !== ''
    return (
      <p className="p-3 text-xs text-muted-foreground">
        {t(filled ? 'widgets.webView.invalidUrl' : 'widgets.webView.noUrl')}
      </p>
    )
  }
  return (
    <WebViewFullscreen enabled={fullscreen}>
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
    </WebViewFullscreen>
  )
}
