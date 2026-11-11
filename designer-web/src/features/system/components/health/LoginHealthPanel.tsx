import { useState } from 'react'
import { Activity, ChevronDown, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { Skeleton } from '@/common/components/ui/skeleton'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useAiHealth, useBackendHealth } from '../../hooks'

type ProbeState = 'checking' | 'ok' | 'error'

const DOT_CLASS: Record<Exclude<ProbeState, 'checking'>, string> = {
  ok: 'bg-success',
  error: 'bg-destructive',
}

interface ProbeRow {
  key: string
  label: string
  state: ProbeState
  detail: string
}

/**
 * Public health check on the sign-in page. Shown only when the backend cannot be
 * reached, so a failed login can be diagnosed without an account.
 */
export function LoginHealthPanel() {
  const { t } = useTranslation()
  const backend = useBackendHealth()
  const down = backend.isError || backend.data?.ok === false
  const [open, setOpen] = useState(true)
  const ai = useAiHealth({ enabled: down })

  const fetching = backend.isFetching || ai.isFetching
  const latency = (ms?: number) => (ms !== undefined ? `${ms} ms` : '')

  const rows: ProbeRow[] = [
    {
      key: 'backend',
      label: t('systemHealth.cards.backend'),
      state: backend.isFetching ? 'checking' : backend.data?.ok ? 'ok' : 'error',
      detail: backend.data?.ok ? latency(backend.data.latencyMs) : (backend.data?.error ?? ''),
    },
    {
      key: 'ai',
      label: '9Router AI',
      state: ai.isFetching ? 'checking' : ai.data?.connected ? 'ok' : 'error',
      detail: ai.data?.connected ? latency(ai.data.latencyMs) : t('systemHealth.status.disconnected'),
    },
  ]

  const refresh = () => void Promise.all([backend.refetch(), ai.refetch()])

  if (!down) return null

  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <section className="mt-4 rounded-xl border border-border/60 text-xs" aria-label={t('auth.healthCheck.title')}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-between text-muted-foreground hover:text-foreground"
          >
            <span className="flex items-center gap-2">
              <Activity size={14} aria-hidden="true" />
              {t('auth.healthCheck.title')}
            </span>
            <ChevronDown size={14} aria-hidden="true" className={cn('transition-transform', open && 'rotate-180')} />
          </Button>
        </CollapsibleTrigger>

        <CollapsibleContent className="space-y-2 border-t border-border/60 px-3 py-3">
          <ul className="space-y-1.5">
            {rows.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-foreground">
                  {row.state === 'checking' ? (
                    <Skeleton className="h-2 w-2 rounded-full bg-warning/70" aria-hidden="true" />
                  ) : (
                    <span className={cn('h-2 w-2 rounded-full', DOT_CLASS[row.state])} aria-hidden="true" />
                  )}
                  {row.label}
                </span>
                <SimpleTooltip content={row.detail}>
                  <span className="truncate text-muted-foreground">
                    {row.state === 'checking' ? t('systemHealth.status.checking') : row.detail}
                  </span>
                </SimpleTooltip>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={refresh} disabled={fetching}>
            <RefreshCw size={14} className={fetching ? 'animate-spin' : ''} aria-hidden="true" />
            {fetching ? t('systemHealth.refreshing') : t('systemHealth.refresh')}
          </Button>
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}
