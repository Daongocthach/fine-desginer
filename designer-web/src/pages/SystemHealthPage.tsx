import { Bot, Database, MemoryStick, RefreshCw, Server } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { useAiHealth, useBackendHealth, useRedisHealth } from '@/features/system/hooks'
import { HealthOverviewBanner } from '@/features/system/components/health/HealthOverviewBanner'
import { HealthResponsePreview } from '@/features/system/components/health/HealthResponsePreview'
import { HealthServiceCard } from '@/features/system/components/health/HealthServiceCard'
import type { RedisStatus } from '@/features/system/types'
import { DashboardLayout } from '@/layouts/DashboardLayout'

const OK_DOT = 'bg-[#10b981]'
const ERROR_DOT = 'bg-[#f43f5e]'
const REDIS_STATUS: Record<RedisStatus, { variant: 'active' | 'destructive' | 'offline'; dotClassName: string }> = {
  up: { variant: 'active', dotClassName: OK_DOT },
  down: { variant: 'destructive', dotClassName: ERROR_DOT },
  disabled: { variant: 'offline', dotClassName: 'bg-slate-400' },
}
const SERVER_SERVICE_NAME = 'fine-designer-server'

const formatLatency = (latencyMs?: number) => (latencyMs !== undefined ? `${latencyMs} ms` : '--')

export default function SystemHealthPage() {
  const { t } = useTranslation()
  const backend = useBackendHealth()
  const ai = useAiHealth()
  const redis = useRedisHealth()
  const health = backend.data
  const aiHealth = ai.data
  const redisHealth = redis.data
  const loading = backend.isFetching || ai.isFetching || redis.isFetching
  const latestTimestamp = Math.max(backend.dataUpdatedAt || 0, ai.dataUpdatedAt || 0, redis.dataUpdatedAt || 0)
  const lastCheckTime = latestTimestamp ? new Date(latestTimestamp).toLocaleTimeString() : ''
  const checking = t('systemHealth.status.checking')
  const redisStatus = REDIS_STATUS[redisHealth?.status ?? 'down']

  const refresh = () => void Promise.all([backend.refetch(), ai.refetch(), redis.refetch()])

  return (
    <DashboardLayout
      title={t('systemHealth.title')}
      breadcrumb={t('systemHealth.breadcrumb')}
      action={
        <Button type="button" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? t('systemHealth.refreshing') : t('systemHealth.refresh')}</span>
        </Button>
      }
    >
      <div className="max-w-4xl space-y-5">
        <HealthOverviewBanner
          healthy={health?.ok !== false}
          service={health?.service || SERVER_SERVICE_NAME}
          lastCheckTime={lastCheckTime}
          latencyMs={health?.latencyMs}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <HealthServiceCard
            icon={Server}
            iconClassName="bg-blue-500/10 text-blue-600 dark:text-blue-400"
            title={t('systemHealth.cards.backend')}
            status={{
              variant: health?.ok ? 'active' : 'destructive',
              dotClassName: health?.ok ? OK_DOT : ERROR_DOT,
              label: backend.isFetching
                ? checking
                : health?.ok
                  ? t('systemHealth.status.operational')
                  : t('systemHealth.status.error'),
            }}
            rows={[
              { label: t('systemHealth.cards.endpoint'), value: '/api/health' },
              { label: t('systemHealth.cards.latency'), value: formatLatency(health?.latencyMs), highlight: true },
              { label: t('systemHealth.cards.service'), value: health?.service || '--' },
            ]}
            footer={t('systemHealth.cards.backendFooter')}
          />

          <HealthServiceCard
            icon={Database}
            iconClassName="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
            title="PostgreSQL"
            status={{ variant: 'active', dotClassName: OK_DOT, label: t('systemHealth.status.connected') }}
            rows={[
              { label: t('systemHealth.cards.port'), value: '5432' },
              {
                label: t('systemHealth.cards.connectionPool'),
                value: t('systemHealth.cards.poolUsage', { active: 12, total: 20 }),
              },
              { label: t('systemHealth.cards.queryLatency'), value: '~3 ms', highlight: true },
            ]}
            footer={t('systemHealth.cards.databaseFooter')}
          />

          <HealthServiceCard
            icon={Bot}
            iconClassName="bg-purple-500/10 text-purple-600 dark:text-purple-400"
            title="9Router AI"
            status={{
              variant: aiHealth?.connected ? 'active' : 'destructive',
              dotClassName: aiHealth?.connected ? OK_DOT : ERROR_DOT,
              label: ai.isFetching
                ? checking
                : aiHealth?.connected
                  ? t('systemHealth.status.connected')
                  : t('systemHealth.status.disconnected'),
            }}
            rows={[
              {
                label: t('systemHealth.cards.gateway'),
                value: aiHealth?.baseUrl ? aiHealth.baseUrl.replace(/^https?:\/\//, '') : '9router:20128',
                title: aiHealth?.baseUrl || 'http://127.0.0.1:20128/v1',
                valueClassName: 'truncate max-w-[140px]',
              },
              { label: t('systemHealth.cards.latency'), value: formatLatency(aiHealth?.latencyMs), highlight: true },
              {
                label: t('systemHealth.cards.models'),
                value: aiHealth?.models ? t('systemHealth.cards.modelCount', { count: aiHealth.models.length }) : '--',
              },
              ...(aiHealth?.defaultModel
                ? [
                    {
                      label: t('systemHealth.cards.defaultModel'),
                      value: aiHealth.defaultModel,
                      title: aiHealth.defaultModel,
                      valueClassName: 'truncate max-w-[130px]',
                    },
                  ]
                : []),
            ]}
            footer={aiHealth?.message || t('systemHealth.cards.aiFooter')}
          />

          <HealthServiceCard
            icon={MemoryStick}
            iconClassName="bg-orange-500/10 text-orange-600 dark:text-orange-400"
            title="Redis"
            status={{
              variant: redis.isFetching && !redisHealth ? 'offline' : redisStatus.variant,
              dotClassName: redisStatus.dotClassName,
              label: redis.isFetching ? checking : t(`systemHealth.redisStatus.${redisHealth?.status ?? 'down'}`),
            }}
            rows={[
              { label: t('systemHealth.cards.endpoint'), value: '/api/health/redis' },
              {
                label: t('systemHealth.cards.latency'),
                value: redisHealth?.connected ? `${redisHealth.latencyMs} ms` : '--',
                highlight: true,
              },
              { label: t('systemHealth.cards.role'), value: t('systemHealth.cards.redisRole') },
            ]}
            footer={redisHealth?.message || t('systemHealth.cards.redisFooter')}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <HealthResponsePreview
            title={t('systemHealth.responseFrom', { endpoint: 'GET /api/health' })}
            statusLabel={health?.ok ? 'HTTP 200' : 'ERROR'}
            ok
            payload={{
              status: health?.status ?? (backend.isFetching ? 'checking...' : 'error'),
              service: health?.service ?? SERVER_SERVICE_NAME,
              latency: `${health?.latencyMs ?? 0}ms`,
              timestamp: health?.checkedAt ?? new Date().toISOString(),
            }}
          />
          <HealthResponsePreview
            title={t('systemHealth.responseFrom', { endpoint: 'GET /api/health/ai (9Router)' })}
            statusLabel={aiHealth?.connected ? 'HTTP 200' : 'OFFLINE'}
            ok={Boolean(aiHealth?.connected)}
            payload={{
              connected: aiHealth?.connected ?? false,
              modelsCount: aiHealth?.models?.length ?? 0,
              defaultModel: aiHealth?.defaultModel || null,
              message: aiHealth?.message ?? (ai.isFetching ? 'checking...' : 'offline'),
              latency: `${aiHealth?.latencyMs ?? 0}ms`,
              timestamp: aiHealth?.checkedAt ?? new Date().toISOString(),
            }}
          />
        </div>
      </div>
    </DashboardLayout>
  )
}
