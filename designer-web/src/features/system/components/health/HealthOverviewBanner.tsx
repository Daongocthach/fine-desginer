import { AlertTriangle, CheckCircle2, Clock, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/common/components/ui/card'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
    <Card
      role="status"
      className={cn(
        'px-4 py-3.5 flex items-center justify-between gap-4 transition-colors',
        healthy ? 'border-success/30' : 'border-destructive/30',
      )}
    >
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            'w-10 h-10 rounded-lg flex items-center justify-center shrink-0',
            healthy ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive',
          )}
        >
          {healthy ? <CheckCircle2 size={22} aria-hidden="true" /> : <AlertTriangle size={22} aria-hidden="true" />}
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
                  healthy ? 'bg-success/70' : 'bg-destructive/70',
                )}
              />
              <span
                className={cn('relative inline-flex rounded-full h-2 w-2', healthy ? 'bg-success' : 'bg-destructive')}
              />
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{t('systemHealth.serviceResponding', { service })}</p>
        </div>
      </div>

      <div className="hidden sm:flex items-center gap-3 text-xs">
        <SimpleTooltip content={t('systemHealth.lastChecked')}>
          <div className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground">
            <Clock size={13} aria-hidden="true" />
            <span className="tabular-nums font-medium text-foreground">{lastCheckTime || '--:--:--'}</span>
          </div>
        </SimpleTooltip>
        <SimpleTooltip content={t('systemHealth.cards.latency')}>
          <div className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground">
            <Zap size={13} className="text-warning" aria-hidden="true" />
            <span className="tabular-nums font-semibold text-foreground">
              {latencyMs !== undefined ? `${latencyMs} ms` : '--'}
            </span>
          </div>
        </SimpleTooltip>
      </div>
    </Card>
  )
}
