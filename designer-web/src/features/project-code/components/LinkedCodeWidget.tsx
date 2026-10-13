import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectCode } from '../hooks/useProjectCode'
import { inlineHtmlOf, sourceHash } from '../utils/inline-html.utils'
import { sandboxDocument } from '../utils/sandbox-document.utils'
import type { DesignerWidget } from '@/features/widgets/types'
import { useVariableWriter } from '@/features/variables/hooks'
import type { VariableWriter } from '@/features/variables/types'
import { getErrorMessage } from '@/services/api'

export function LinkedCodeWidget({
  widget,
  projectId,
  runtime,
  values,
  onNavigate,
  children,
}: {
  widget: DesignerWidget
  projectId?: string
  runtime?: boolean
  values: Record<string, unknown>
  onNavigate?: (screenId: string) => void
  children: (text?: string) => ReactNode
}) {
  const { t } = useTranslation()
  const query = useProjectCode(projectId)
  const writeVariable = useVariableWriter()
  // HTML written on the widget wins; a linked HTML asset is the legacy fallback.
  const inlineHtml = inlineHtmlOf(widget.config)
  const linkedHtml = inlineHtml
    ? undefined
    : query.data?.find((item) => item.id === widget.config.htmlAssetId && item.kind === 'HTML')
  const html = inlineHtml
    ? { key: `inline:${sourceHash(inlineHtml)}`, source: inlineHtml }
    : linkedHtml && { key: `${linkedHtml.id}:${linkedHtml.revision}`, source: linkedHtml.source }
  const script = query.data?.find((item) => item.id === widget.config.scriptAssetId && item.kind === 'SCRIPT')
  const missingHtml = !inlineHtml && !!widget.config.htmlAssetId && !!query.data && !linkedHtml
  const missingScript = !!widget.config.scriptAssetId && !!query.data && !script
  if (query.error)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        {query.error.message}
      </p>
    )
  if (query.isPending)
    return (
      <p role="status" className="p-2 text-xs">
        {t('codeWidget.loading')}
      </p>
    )
  if (missingHtml || missingScript)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        {missingHtml ? t('codeWidget.missingHtml') : t('codeWidget.missingScript')}
      </p>
    )
  if (widget.type.toUpperCase() === 'HTML' && !html)
    return <p className="p-3 text-xs text-muted-foreground">{t('widgets.selectHtmlTemplate')}</p>
  const source = runtime ? (script?.source ?? '') : ''
  const name = typeof widget.config.scriptFunction === 'string' ? widget.config.scriptFunction : ''
  const event = typeof widget.config.scriptEvent === 'string' ? widget.config.scriptEvent : 'onClick'
  return (
    <CodeFrame
      key={`${html?.key}:${script?.id}:${script?.revision}:${name}:${event}:${runtime}`}
      html={html?.source ?? ''}
      hasHtml={!!html}
      source={source}
      functionName={name}
      eventName={event}
      values={values}
      onNavigate={onNavigate}
      writeVariable={writeVariable}
      runtime={runtime}
      title={widget.name || t('codeWidget.frameTitle')}
    >
      {children}
    </CodeFrame>
  )
}

function CodeFrame({
  html,
  hasHtml,
  source,
  functionName,
  eventName,
  values,
  onNavigate,
  writeVariable,
  runtime,
  title,
  children,
}: {
  html: string
  hasHtml: boolean
  source: string
  functionName: string
  eventName: string
  values: Record<string, unknown>
  onNavigate?: (id: string) => void
  writeVariable?: VariableWriter | null
  runtime?: boolean
  title: string
  children: (text?: string) => ReactNode
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState<string>()
  const missingExportMessage = t('codeWidget.missingExport', { name: functionName })
  const document = useMemo(
    () => sandboxDocument(html, source, functionName, eventName, missingExportMessage),
    [html, source, functionName, eventName, missingExportMessage],
  )
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== ref.current?.contentWindow || event.origin !== 'null' || event.data?.channel !== 'fine-code')
        return
      const { type, value } = event.data
      if (type === 'ready') setReady(true)
      if (type === 'error' && typeof value === 'string') setError(value.slice(0, 500))
      if (type === 'text' && typeof value === 'string') setText(value.slice(0, 10000))
      if (type === 'navigate' && runtime && typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value))
        onNavigate?.(value)
      if (type === 'setVar') void setVariable(value)
    }
    /** `ctx.setVar(name, value)`: written through the page's writer, the result goes back to the script. */
    async function setVariable(request: unknown) {
      const frame = ref.current?.contentWindow
      const { id, name, value } = (request ?? {}) as { id?: unknown; name?: unknown; value?: unknown }
      if (!frame || typeof id !== 'number') return
      const reply = (error?: string) =>
        frame.postMessage({ channel: 'fine-code', type: 'setVarResult', value: { id, error } }, '*')
      if (typeof name !== 'string' || !name.trim() || name.length > 150)
        return reply(t('codeWidget.variableNameInvalid'))
      if (!runtime || !writeVariable) return reply(t('codeWidget.variablesUnavailable'))
      try {
        await writeVariable(name.trim(), value ?? null)
        reply()
      } catch (error) {
        reply(getErrorMessage(error, t('codeWidget.variableWriteFailed', { name })).slice(0, 500))
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [onNavigate, runtime, t, writeVariable])
  useEffect(() => {
    if (ready) ref.current?.contentWindow?.postMessage({ channel: 'fine-code', type: 'values', value: values }, '*')
  }, [ready, values])
  function send(type: string, value?: unknown) {
    if (runtime && ready)
      ref.current?.contentWindow?.postMessage({ channel: 'fine-code', type: 'event', value: { type, value } }, '*')
  }
  return (
    <div
      className="relative h-full w-full"
      onClick={() => send('onClick')}
      onChange={(event) => send('onChange', (event.target as HTMLInputElement).value)}
    >
      {!hasHtml && children(text)}
      <iframe
        ref={ref}
        title={title}
        srcDoc={document}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        className={hasHtml ? `h-full w-full border-0 ${runtime ? '' : 'pointer-events-none'}` : 'hidden'}
      />
      {error && (
        <p
          role="alert"
          className="absolute inset-x-0 bottom-0 max-h-full overflow-auto bg-destructive p-1 text-xs text-destructive-foreground"
        >
          {t('codeWidget.scriptError', { message: error })}
        </p>
      )}
    </div>
  )
}
