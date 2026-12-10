import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectCode } from '../hooks/useProjectCode'
import { inlineHtmlOf, sourceHash } from '../utils/inline-html.utils'
import { HTML_FRAME_CHANNEL, htmlFrameDocument } from '../utils/sandbox-document.utils'
import { useHtmlApi, useHtmlFetch, type ProjectApiCaller } from '../script-host/html-api.context'
import type { ScriptFetcher, ScriptFetchOptions } from '../services/script-http-api.service'
import type { DesignerWidget } from '@/features/widgets/types'

/** Writes a tag named in the HTML (`fine.writeTag`); resolves whether it was written. */
export type HtmlTagWriter = (name: string, value: unknown) => Promise<boolean>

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
  tags,
  text,
  locale,
  onEvent,
  onWriteTag,
}: {
  widget: DesignerWidget
  projectId?: string
  runtime?: boolean
  values: Record<string, unknown>
  /** Values of the tags the HTML names (`config.htmlTagRefs`), by name. */
  tags?: Record<string, unknown>
  /** Text set by a script (`ctx.setText`). */
  text?: string
  /** Runtime language (`fine.locale`). */
  locale?: string
  onEvent?: (event: HtmlWidgetEvent) => void
  /** Runtime only: a `fine.writeTag` call; resolves whether the tag was written. */
  onWriteTag?: HtmlTagWriter
}) {
  const { t } = useTranslation()
  const callApi = useHtmlApi()
  const fetchHttp = useHtmlFetch()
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
      // A new frame when API calls become available, so its code loads its data again.
      key={callApi || fetchHttp ? `${html.key}:api` : html.key}
      html={html.source}
      values={values}
      tags={tags}
      text={text}
      locale={locale}
      runtime={runtime}
      onEvent={onEvent}
      onWriteTag={onWriteTag}
      onCallApi={callApi}
      onFetchHttp={fetchHttp}
      title={widget.name || t('codeWidget.frameTitle')}
    />
  )
}

function HtmlFrame({
  html,
  values,
  tags,
  text,
  locale,
  runtime,
  onEvent,
  onWriteTag,
  onCallApi,
  onFetchHttp,
  title,
}: {
  html: string
  values: Record<string, unknown>
  tags?: Record<string, unknown>
  text?: string
  locale?: string
  runtime?: boolean
  onEvent?: (event: HtmlWidgetEvent) => void
  onWriteTag?: HtmlTagWriter
  /** `fine.api(name, vars)` (runtime, preview, designer simulator); absent = calls are refused. */
  onCallApi?: ProjectApiCaller
  /** `fine.fetch(url, options)` (runtime, preview, designer simulator); absent = calls are refused. */
  onFetchHttp?: ScriptFetcher
  title: string
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const document = useMemo(() => htmlFrameDocument(html), [html])
  const onEventRef = useRef(onEvent)
  const onWriteTagRef = useRef(onWriteTag)
  const onCallApiRef = useRef(onCallApi)
  const onFetchHttpRef = useRef(onFetchHttp)
  useEffect(() => {
    onEventRef.current = onEvent
    onWriteTagRef.current = onWriteTag
    onCallApiRef.current = onCallApi
    onFetchHttpRef.current = onFetchHttp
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
      if (type === 'writeTag') {
        const id = value?.id
        const reply = (ok: boolean) =>
          ref.current?.contentWindow?.postMessage(
            { channel: HTML_FRAME_CHANNEL, type: 'writeResult', value: { id, ok } },
            '*',
          )
        // Outside the runtime there is no writer: the call resolves false.
        const write = runtime ? onWriteTagRef.current : undefined
        if (typeof value?.name !== 'string' || !write) reply(false)
        else
          void write(value.name.slice(0, 300), value.value).then(
            (ok) => reply(ok),
            () => reply(false),
          )
      }
      if (type === 'api') answerApiCall(ref.current?.contentWindow, onCallApiRef.current, value)
      if (type === 'fetch') answerFetchCall(ref.current?.contentWindow, onFetchHttpRef.current, value)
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
    if (ready && tags)
      ref.current?.contentWindow?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'tags', value: tags }, '*')
  }, [ready, tags])
  useEffect(() => {
    if (ready && text !== undefined)
      ref.current?.contentWindow?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'text', value: text }, '*')
  }, [ready, text])
  useEffect(() => {
    if (ready && locale)
      ref.current?.contentWindow?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'locale', value: locale }, '*')
  }, [ready, locale])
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

/** Answers a `fine.api` call of an HTML frame with `apiResult {id, ok, value, error}`. */
function answerApiCall(
  frame: Window | null | undefined,
  callApi: ProjectApiCaller | undefined,
  request: Record<string, unknown> | undefined,
) {
  const id = request?.id
  const reply = (result: { ok: boolean; value?: unknown; error?: string }) =>
    frame?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'apiResult', value: { id, ...result } }, '*')
  const name = typeof request?.name === 'string' ? request.name.slice(0, 200) : ''
  const vars = request?.vars
  if (!callApi || !name) {
    reply({ ok: false, error: 'API calls are unavailable here' })
    return
  }
  const plainVars =
    vars && typeof vars === 'object' && !Array.isArray(vars) ? (vars as Record<string, unknown>) : undefined
  void callApi(name, plainVars).then(
    (value) => reply({ ok: true, value }),
    (error: unknown) =>
      reply({ ok: false, error: (error instanceof Error ? error.message : String(error)).slice(0, 500) }),
  )
}

/** Answers a `fine.fetch` call of an HTML frame with `fetchResult {id, ok, value, error}`. */
function answerFetchCall(
  frame: Window | null | undefined,
  fetchHttp: ScriptFetcher | undefined,
  request: Record<string, unknown> | undefined,
) {
  const id = request?.id
  const reply = (result: { ok: boolean; value?: unknown; error?: string }) =>
    frame?.postMessage({ channel: HTML_FRAME_CHANNEL, type: 'fetchResult', value: { id, ...result } }, '*')
  const url = typeof request?.url === 'string' ? request.url : ''
  const options =
    request?.options && typeof request.options === 'object' && !Array.isArray(request.options)
      ? (request.options as ScriptFetchOptions)
      : undefined
  if (!fetchHttp || !url) {
    reply({ ok: false, error: 'Fetch is unavailable here' })
    return
  }
  void fetchHttp(url, options).then(
    (value) => reply({ ok: true, value }),
    (error: unknown) =>
      reply({ ok: false, error: (error instanceof Error ? error.message : String(error)).slice(0, 500) }),
  )
}
