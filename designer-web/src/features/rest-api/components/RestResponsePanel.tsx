import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { cn } from '@/utils/cn'
import { REST_TAB_TRIGGER_CLASS, REST_TABS_LIST_CLASS } from '../constants'
import type { HttpApiSendResult } from '../types/rest-api.types'
import {
  byteLength,
  formatBytes,
  responseBodyText,
  statusTone,
  type StatusTone,
  type SuccessfulSend,
} from '../utils/rest-api-response.utils'

const TONE_VARIANT: Record<StatusTone, 'active' | 'primary' | 'warning' | 'destructive' | 'outline'> = {
  success: 'active',
  redirect: 'primary',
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
}: {
  result?: HttpApiSendResult
  sending: boolean
  error?: string
  className?: string
}) {
  const { t } = useTranslation()
  const [view, setView] = useState('body')
  const shell = (content: React.ReactNode) => (
    <section className={cn('flex min-h-0 flex-col', className)} aria-label={t('restApi.response')}>
      {content}
    </section>
  )

  if (sending) {
    return shell(
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground" role="status">
        <Spinner className="size-4" />
        <span>{t('restApi.sending')}</span>
      </div>,
    )
  }
  if (error) {
    return shell(
      <p role="alert" className="p-3 text-xs break-words text-destructive">
        {error}
      </p>,
    )
  }
  if (!result) {
    return shell(
      <p className="flex flex-1 items-center justify-center p-3 text-xs text-muted-foreground">
        {t('restApi.noResponse')}
      </p>,
    )
  }
  if (!result.success) {
    return shell(
      <div className="space-y-1 p-3">
        <p className="text-xs font-medium text-destructive" role="alert">
          {result.message}
        </p>
        <p className="text-2xs text-muted-foreground">
          {t('restApi.duration')}: {result.durationMs} ms
        </p>
      </div>,
    )
  }

  const tone = statusTone(result.status)
  return shell(
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2 text-xs">
        <Badge variant={TONE_VARIANT[tone]} className="font-mono">
          {result.status} {result.statusText}
        </Badge>
        <span className="text-muted-foreground">
          {t('restApi.duration')}: {result.durationMs} ms
        </span>
        <span className="text-muted-foreground">
          {t('restApi.size')}: {formatBytes(byteLength(result.body))}
        </span>
      </div>
      <Tabs value={view} onValueChange={setView} className="flex min-h-0 flex-1 flex-col">
        <TabsList className={REST_TABS_LIST_CLASS}>
          <TabsTrigger value="body" className={REST_TAB_TRIGGER_CLASS}>{t('restApi.responseBody')}</TabsTrigger>
          <TabsTrigger value="headers" className={REST_TAB_TRIGGER_CLASS}>{t('restApi.responseHeaders')}</TabsTrigger>
        </TabsList>
        <TabsContent value="body" className="min-h-0 flex-1 overflow-auto p-3">
          <ResponseBody result={result} />
        </TabsContent>
        <TabsContent value="headers" className="min-h-0 flex-1 overflow-auto p-3">
          <ResponseHeaders headers={result.headers} />
        </TabsContent>
      </Tabs>
    </>,
  )
}

function ResponseBody({ result }: { result: SuccessfulSend }) {
  const { t } = useTranslation()
  const text = responseBodyText(result)
  if (!text) return <p className="text-xs text-muted-foreground">{t('restApi.emptyBody')}</p>
  return <pre className="font-mono text-xs leading-5 break-all whitespace-pre-wrap text-foreground">{text}</pre>
}

function ResponseHeaders({ headers }: { headers: Record<string, string> }) {
  const { t } = useTranslation()
  const entries = Object.entries(headers)
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">{t('restApi.noHeaders')}</p>
  return (
    <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono text-xs">
      {entries.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="font-semibold text-muted-foreground">{name}</dt>
          <dd className="break-all">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
