import { AlertTriangle, CheckCircle2, Clock, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

interface HealthOverviewBannerProps {
  healthy: boolean
  service: string
  lastCheckTime: string
  latencyMs?: number
}

export function HealthOverviewBanner({ healthy, service, lastCheckTime, latencyMs }: HealthOverviewBannerProps) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      className={cn(
        'p-5 rounded-xl border flex items-center justify-between gap-4 transition-all shadow-xs',
        healthy
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
          : 'bg-destructive/10 border-destructive/30 text-destructive',
      )}
    >
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            'w-11 h-11 rounded-lg flex items-center justify-center shrink-0',
            healthy ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-destructive/20 text-destructive',
          )}
        >
          {healthy ? <CheckCircle2 size={24} aria-hidden="true" /> : <AlertTriangle size={24} aria-hidden="true" />}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-foreground">
              {healthy ? t('systemHealth.healthy') : t('systemHealth.unhealthy')}
            </h2>
            <span className="flex h-2 w-2 relative" aria-hidden="true">
              <span
                className={cn(
                  'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
                  healthy ? 'bg-emerald-400' : 'bg-rose-400',
                )}
              />
              <span
                className={cn('relative inline-flex rounded-full h-2 w-2', healthy ? 'bg-emerald-500' : 'bg-rose-500')}
              />
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{t('systemHealth.serviceResponding', { service })}</p>
        </div>
      </div>

      <div className="hidden sm:flex items-center gap-3 text-xs">
        <div
          className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground shadow-xs"
          title={t('systemHealth.lastChecked')}
        >
          <Clock size={13} aria-hidden="true" />
          <span className="font-mono text-foreground">{lastCheckTime || '--:--:--'}</span>
        </div>
        <div
          className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground shadow-xs"
          title={t('systemHealth.cards.latency')}
        >
          <Zap size={13} className="text-amber-500" aria-hidden="true" />
          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
            {latencyMs !== undefined ? `${latencyMs} ms` : '--'}
          </span>
        </div>
      </div>
    </div>
  )
}
