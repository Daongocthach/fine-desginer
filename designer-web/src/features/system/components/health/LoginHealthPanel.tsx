import { useState } from 'react'
import { Activity, ChevronDown, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { useAiHealth, useBackendHealth, useRedisHealth } from '../../hooks'

type ProbeState = 'checking' | 'ok' | 'error' | 'off'

const DOT_CLASS: Record<ProbeState, string> = {
  checking: 'bg-amber-400 animate-pulse',
  ok: 'bg-emerald-500',
  error: 'bg-rose-500',
  off: 'bg-slate-400',
}

interface ProbeRow {
  key: string
  label: string
  state: ProbeState
  detail: string
}

/**
 * Public health check shown on the sign-in page, so a failed login can be
 * diagnosed without an account. The probes run only once the panel is opened.
 */
export function LoginHealthPanel() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const backend = useBackendHealth({ enabled: open })
  const redis = useRedisHealth({ enabled: open })
  const ai = useAiHealth({ enabled: open })

  const fetching = backend.isFetching || redis.isFetching || ai.isFetching
  const latency = (ms?: number) => (ms !== undefined ? `${ms} ms` : '')

  const rows: ProbeRow[] = [
    {
      key: 'backend',
      label: t('systemHealth.cards.backend'),
      state: backend.isFetching ? 'checking' : backend.data?.ok ? 'ok' : 'error',
      detail: backend.data?.ok ? latency(backend.data.latencyMs) : (backend.data?.error ?? ''),
    },
    {
      key: 'redis',
      label: 'Redis',
      state: redis.isFetching
        ? 'checking'
        : redis.data?.status === 'up'
          ? 'ok'
          : redis.data?.status === 'disabled'
            ? 'off'
            : 'error',
      detail: t(`systemHealth.redisStatus.${redis.data?.status ?? 'down'}`),
    },
    {
      key: 'ai',
      label: '9Router AI',
      state: ai.isFetching ? 'checking' : ai.data?.connected ? 'ok' : 'error',
      detail: ai.data?.connected ? latency(ai.data.latencyMs) : t('systemHealth.status.disconnected'),
    },
  ]

  const refresh = () => void Promise.all([backend.refetch(), redis.refetch(), ai.refetch()])

  return (
    <section className="mt-4 rounded-xl border border-border/60 text-xs" aria-label={t('auth.healthCheck.title')}>
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-between text-muted-foreground hover:text-foreground"
        aria-expanded={open}
        aria-controls="login-health-body"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex items-center gap-2">
          <Activity size={14} aria-hidden="true" />
          {t('auth.healthCheck.title')}
        </span>
        <ChevronDown size={14} aria-hidden="true" className={cn('transition-transform', open && 'rotate-180')} />
      </Button>

      {open && (
        <div id="login-health-body" className="space-y-2 border-t border-border/60 px-3 py-3">
          <ul className="space-y-1.5">
            {rows.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-foreground">
                  <span className={cn('h-2 w-2 rounded-full', DOT_CLASS[row.state])} aria-hidden="true" />
                  {row.label}
                </span>
                <span className="truncate text-muted-foreground" title={row.detail}>
                  {row.state === 'checking' ? t('systemHealth.status.checking') : row.detail}
                </span>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={refresh} disabled={fetching}>
            <RefreshCw size={14} className={fetching ? 'animate-spin' : ''} aria-hidden="true" />
            {fetching ? t('systemHealth.refreshing') : t('systemHealth.refresh')}
          </Button>
        </div>
      )}
    </section>
  )
}
