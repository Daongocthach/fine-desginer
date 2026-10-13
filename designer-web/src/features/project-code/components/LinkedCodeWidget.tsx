import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectCode } from '../hooks/useProjectCode'
import { inlineHtmlOf, sourceHash } from '../utils/inline-html.utils'
import { HTML_FRAME_CHANNEL, htmlFrameDocument } from '../utils/sandbox-document.utils'
import type { DesignerWidget } from '@/features/widgets/types'

/** Event of an HTML widget: a click, or a change of one of its inputs. */
export type HtmlWidgetEvent =
  { type: 'CLICK'; targetId: string } | { type: 'INPUT_CHANGE'; value: unknown; checked?: boolean; targetId: string }

/**
 * HTML of a widget (inline HTML, or a linked legacy HTML asset) in a sandboxed
 * frame. Only HTML widgets have a frame; their scripts run in the screen's
 * script host through the widget's actions.
 */
export function LinkedCodeWidget({
  widget,
  projectId,
  runtime,
  values,
  text,
  onEvent,
}: {
  widget: DesignerWidget
  projectId?: string
  runtime?: boolean
  values: Record<string, unknown>
  /** Text set by a script (`ctx.setText`). */
  text?: string
  onEvent?: (event: HtmlWidgetEvent) => void
}) {
  const { t } = useTranslation()
  const inlineHtml = inlineHtmlOf(widget.config)
  // Only legacy widgets linking an HTML asset need the project's code.
  const query = useProjectCode(inlineHtml ? undefined : projectId)
  const linkedHtml = inlineHtml
    ? undefined
    : query.data?.find((item) => item.id === widget.config.htmlAssetId && item.kind === 'HTML')
  const html = inlineHtml
    ? { key: `inline:${sourceHash(inlineHtml)}`, source: inlineHtml }
    : linkedHtml && { key: `${linkedHtml.id}:${linkedHtml.revision}`, source: linkedHtml.source }
  const missingHtml = !inlineHtml && !!widget.config.htmlAssetId && !!query.data && !linkedHtml
  if (!inlineHtml && query.error)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        {query.error.message}
      </p>
    )
  if (!inlineHtml && widget.config.htmlAssetId && query.isPending)
    return (
      <p role="status" className="p-2 text-xs">
        {t('codeWidget.loading')}
      </p>
    )
  if (missingHtml)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        {t('codeWidget.missingHtml')}
      </p>
    )
  if (!html) return <p className="p-3 text-xs text-muted-foreground">{t('widgets.selectHtmlTemplate')}</p>
  return (
    <HtmlFrame
      key={html.key}
      html={html.source}
      values={values}
      text={text}
      runtime={runtime}
      onEvent={onEvent}
      title={widget.name || t('codeWidget.frameTitle')}
    />
  )
}

function HtmlFrame({
  html,
  values,
  text,
  runtime,
  onEvent,
  title,
}: {
  html: string
  values: Record<string, unknown>
  text?: string
  runtime?: boolean
  onEvent?: (event: HtmlWidgetEvent) => void
  title: string
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const document = useMemo(() => htmlFrameDocument(html), [html])
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  })
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.source !== ref.current?.contentWindow ||
        event.origin !== 'null' ||
        event.data?.channel !== HTML_FRAME_CHANNEL
      )
        return
      const { type, value } = event.data as { type: string; value?: Record<string, unknown> }
      if (type === 'ready') setReady(true)
      if (!runtime) return
      const targetId = typeof value?.targetId === 'string' ? value.targetId.slice(0, 200) : ''
      if (type === 'click') onEventRef.current?.({ type: 'CLICK', targetId })
      if (type === 'input')
        onEventRef.current?.({
          type: 'INPUT_CHANGE',
          value: typeof value?.value === 'string' ? value.value.slice(0, 10000) : value?.value,
          checked: typeof value?.checked === 'boolean' ? value.checked : undefined,
          targetId,
        })
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [runtime])
  useEffect(() => {
    if (ready)
      ref.current?.contentWindow?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'values', value: values }, '*')
  }, [ready, values])
  useEffect(() => {
    if (ready && text !== undefined)
      ref.current?.contentWindow?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'text', value: text }, '*')
  }, [ready, text])
  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={document}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      className={`h-full w-full border-0 ${runtime ? '' : 'pointer-events-none'}`}
    />
  )
}
