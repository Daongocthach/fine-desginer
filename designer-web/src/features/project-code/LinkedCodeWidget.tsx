import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import { useProjectCode } from './use-project-code'
import { sandboxDocument } from './sandbox-document'

export default function LinkedCodeWidget({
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
  const query = useProjectCode(projectId)
  const html = query.data?.find((item) => item.id === widget.config.htmlAssetId && item.kind === 'HTML')
  const script = query.data?.find((item) => item.id === widget.config.scriptAssetId && item.kind === 'SCRIPT')
  const missingHtml = !!widget.config.htmlAssetId && !!query.data && !html
  const missingScript = !!widget.config.scriptAssetId && !!query.data && !script
  if (query.error)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        {query.error.message}
      </p>
    )
  if (query.isPending) return <p className="p-2 text-xs">Đang tải code…</p>
  if (missingHtml || missingScript)
    return (
      <p role="alert" className="p-2 text-xs text-destructive">
        Không tìm thấy {missingHtml ? 'HTML' : 'script'} liên kết.
      </p>
    )
  if (widget.type.toUpperCase() === 'HTML' && !html)
    return <p className="p-3 text-xs text-muted-foreground">Chọn mẫu HTML trong Thuộc tính → HTML & Script.</p>
  const source = runtime ? (script?.source ?? '') : ''
  const name = typeof widget.config.scriptFunction === 'string' ? widget.config.scriptFunction : ''
  const event = typeof widget.config.scriptEvent === 'string' ? widget.config.scriptEvent : 'onClick'
  return (
    <CodeFrame
      key={`${html?.id}:${html?.revision}:${script?.id}:${script?.revision}:${name}:${event}:${runtime}`}
      html={html?.source ?? ''}
      hasHtml={!!html}
      source={source}
      functionName={name}
      eventName={event}
      values={values}
      onNavigate={onNavigate}
      runtime={runtime}
      title={widget.name || 'Widget HTML'}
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
  runtime?: boolean
  title: string
  children: (text?: string) => ReactNode
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState<string>()
  const document = useMemo(
    () => sandboxDocument(html, source, functionName, eventName),
    [html, source, functionName, eventName],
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
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [onNavigate, runtime])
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
          Script: {error}
        </p>
      )}
    </div>
  )
}
