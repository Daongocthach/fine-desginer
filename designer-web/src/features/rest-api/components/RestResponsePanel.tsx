import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { cn } from '@/utils/cn'
import { REST_TAB_COUNT_CLASS, REST_TAB_TRIGGER_CLASS, REST_TABS_LIST_CLASS } from '../constants'
import type { HttpApiSendResult } from '../types/rest-api.types'
import {
  byteLength,
  formatBytes,
  responseBodyText,
  statusTone,
  type StatusTone,
  type SuccessfulSend,
} from '../utils/rest-api-response.utils'
import { RestCopyButton } from './RestCopyButton'
import { RestSavedVariablesLine } from './RestSavedVariablesLine'

const TONE_VARIANT: Record<StatusTone, 'active' | 'info' | 'warning' | 'destructive' | 'outline'> = {
  success: 'active',
  redirect: 'info',
  clientError: 'warning',
  serverError: 'destructive',
  other: 'outline',
}

/** Result of the last Send: status, time and size, then the body or the headers. */
export function RestResponsePanel({
  result,
  sending,
  error,
  className,
  style,
}: {
  result?: HttpApiSendResult
  sending: boolean
  error?: string
  className?: string
  style?: CSSProperties
}) {
  const { t } = useTranslation()
  const [view, setView] = useState('body')
  const shell = (content: React.ReactNode) => (
    <section
      style={style}
      className={cn('flex min-h-0 flex-col bg-card', className)}
      aria-label={t('restApi.response')}
    >
      {content}
    </section>
  )

  if (sending) {
    return shell(
      <div
        className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-muted-foreground"
        role="status"
      >
        <Spinner className="size-5 text-primary" />
        <span>{t('restApi.sending')}</span>
      </div>,
    )
  }
  if (error) {
    return shell(
      <>
        <StripShell>
          <Badge variant="destructive">{t('restApi.sendFailed')}</Badge>
        </StripShell>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs break-words text-destructive"
          >
            {error}
          </p>
        </div>
      </>,
    )
  }
  if (!result) {
    return shell(
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <Send className="size-8 text-muted-foreground/50" aria-hidden="true" />
        <p className="text-xs text-muted-foreground">{t('restApi.noResponse')}</p>
      </div>,
    )
  }
  if (!result.success) {
    return shell(
      <>
        <StripShell>
          <Badge variant="destructive">{t('restApi.sendFailed')}</Badge>
          <span className="tabular-nums text-muted-foreground">
            {t('restApi.duration')}: {result.durationMs} ms
          </span>
        </StripShell>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs break-words text-destructive"
          >
            {result.message}
          </p>
        </div>
      </>,
    )
  }

  const tone = statusTone(result.status)
  const headerCount = Object.keys(result.headers).length
  return shell(
    <>
      <StripShell>
        <Badge variant={TONE_VARIANT[tone]} className="font-mono font-semibold">
          {result.status} {result.statusText}
        </Badge>
        <span className="tabular-nums text-muted-foreground">
          {t('restApi.duration')}: {result.durationMs} ms
        </span>
        <span className="tabular-nums text-muted-foreground">
          {t('restApi.size')}: {formatBytes(byteLength(result.body))}
        </span>
      </StripShell>
      <RestSavedVariablesLine items={result.savedVariables} />
      <Tabs value={view} onValueChange={setView} className="flex min-h-0 flex-1 flex-col">
        <TabsList className={REST_TABS_LIST_CLASS}>
          <TabsTrigger value="body" className={REST_TAB_TRIGGER_CLASS}>
            {t('restApi.responseBody')}
          </TabsTrigger>
          <TabsTrigger value="headers" className={REST_TAB_TRIGGER_CLASS}>
            {t('restApi.responseHeaders')}
            {headerCount > 0 && <span className={REST_TAB_COUNT_CLASS}>{headerCount}</span>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="body" className="flex min-h-0 flex-1 flex-col p-4">
          <ResponseBody result={result} />
        </TabsContent>
        <TabsContent value="headers" className="min-h-0 flex-1 overflow-auto p-4">
          <ResponseHeaders headers={result.headers} />
        </TabsContent>
      </Tabs>
    </>,
  )
}

/** Thin status strip above the response content. */
function StripShell({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2 text-xs">{children}</div>
}

function ResponseBody({ result }: { result: SuccessfulSend }) {
  const { t } = useTranslation()
  const text = responseBodyText(result)
  if (!text) return <p className="text-xs text-muted-foreground">{t('restApi.emptyBody')}</p>
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <RestCopyButton
        text={text}
        className="absolute top-2 right-2 z-10 border border-border bg-card/90 backdrop-blur-sm"
      />
      <pre className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap text-foreground">
        {text}
      </pre>
    </div>
  )
}

function ResponseHeaders({ headers }: { headers: Record<string, string> }) {
  const { t } = useTranslation()
  const entries = Object.entries(headers)
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">{t('restApi.noHeaders')}</p>
  return (
    <dl className="divide-y divide-border overflow-hidden rounded-lg border border-border font-mono text-xs">
      {entries.map(([name, value]) => (
        <div key={name} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-3 px-3 py-2">
          <dt className="font-semibold break-all text-muted-foreground">{name}</dt>
          <dd className="break-all text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
