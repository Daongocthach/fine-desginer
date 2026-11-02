import { Bot, Database, RefreshCw, Server } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { useAiHealth, useBackendHealth } from '@/features/system/hooks'
import { HealthOverviewBanner } from '@/features/system/components/health/HealthOverviewBanner'
import { HealthServicesTable } from '@/features/system/components/health/HealthServicesTable'
import { SystemResourcesGrid } from '@/features/system/components/health/SystemResourcesGrid'
import { formatBytes, formatUptimeCompact } from '@/features/system/utils'
import { DashboardLayout } from '@/layouts/DashboardLayout'

const OK_DOT = 'bg-success'
const ERROR_DOT = 'bg-destructive'
const SERVER_SERVICE_NAME = 'fine-designer-server'

const formatLatency = (latencyMs?: number) => (latencyMs !== undefined ? `${latencyMs} ms` : '--')

export default function SystemHealthPage() {
  const { t } = useTranslation()
  const backend = useBackendHealth()
  const ai = useAiHealth()
  const health = backend.data
  const aiHealth = ai.data
  const initialLoading = backend.isLoading || ai.isLoading
  const loading = backend.isFetching || ai.isFetching
  const latestTimestamp = Math.max(backend.dataUpdatedAt || 0, ai.dataUpdatedAt || 0)
  const lastCheckTime = latestTimestamp ? new Date(latestTimestamp).toLocaleTimeString() : ''
  const checking = t('systemHealth.status.checking')

  const refresh = () => void Promise.all([backend.refetch(), ai.refetch()])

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
      {initialLoading ? (
        <LoadingState message={t('systemHealth.loading')} className="max-w-6xl" />
      ) : (
        <div className="max-w-6xl space-y-4">
          <HealthOverviewBanner
            healthy={health?.ok !== false}
            service={health?.service || SERVER_SERVICE_NAME}
            lastCheckTime={lastCheckTime}
            latencyMs={health?.latencyMs}
          />

          <SystemResourcesGrid system={health?.system} />

          <HealthServicesTable
            rows={[
              {
                key: 'backend',
                icon: Server,
                iconClassName: 'bg-primary/10 text-primary',
                name: t('systemHealth.cards.backend'),
                description: t('systemHealth.cards.backendFooter'),
                status: {
                  variant: health?.ok ? 'active' : 'destructive',
                  dotClassName: health?.ok ? OK_DOT : ERROR_DOT,
                  label: backend.isFetching
                    ? checking
                    : health?.ok
                      ? t('systemHealth.status.operational')
                      : t('systemHealth.status.error'),
                },
                endpoint: '/api/health',
                latency: formatLatency(health?.latencyMs),
                details: [
                  { label: t('systemHealth.cards.service'), value: health?.service || '--' },
                  ...(health?.system
                    ? [
                        {
                          label: t('systemHealth.cards.ram'),
                          value: `${formatBytes(health.system.memory.systemUsedBytes)} / ${formatBytes(health.system.memory.systemTotalBytes)} (${health.system.memory.systemUsagePercent}%)`,
                          title: `Heap: ${formatBytes(health.system.memory.processHeapUsedBytes)} / ${formatBytes(health.system.memory.processHeapTotalBytes)}, RSS: ${formatBytes(health.system.memory.processRssBytes)}`,
                        },
                        {
                          label: t('systemHealth.cards.uptime'),
                          value: formatUptimeCompact(health.system.uptime.processSeconds),
                          title: `Process: ${formatUptimeCompact(health.system.uptime.processSeconds)}, OS: ${formatUptimeCompact(health.system.uptime.systemSeconds)}`,
                        },
                      ]
                    : []),
                ],
                response: {
                  statusLabel: health?.ok ? 'HTTP 200' : 'ERROR',
                  ok: true,
                  payload: {
                    status: health?.status ?? (backend.isFetching ? 'checking...' : 'error'),
                    service: health?.service ?? SERVER_SERVICE_NAME,
                    latency: `${health?.latencyMs ?? 0}ms`,
                    timestamp: health?.checkedAt ?? new Date().toISOString(),
                    database: health?.database,
                    system: health?.system,
                  },
                },
              },
              {
                key: 'postgres',
                icon: Database,
                iconClassName: 'bg-info/10 text-info',
                name: 'PostgreSQL',
                description: t('systemHealth.cards.databaseFooter'),
                status: {
                  variant: health?.database?.status === 'down' ? 'destructive' : 'active',
                  dotClassName: health?.database?.status === 'down' ? ERROR_DOT : OK_DOT,
                  label:
                    health?.database?.status === 'down'
                      ? t('systemHealth.status.disconnected')
                      : t('systemHealth.status.connected'),
                },
                endpoint: `${t('systemHealth.cards.port')} 5432`,
                latency: formatLatency(health?.database?.latencyMs),
                details: [
                  {
                    label: t('systemHealth.cards.connectionPool'),
                    value: t('systemHealth.cards.poolUsage', { active: 12, total: 20 }),
                  },
                ],
                response: {
                  statusLabel:
                    health?.database?.status === 'up'
                      ? 'READY'
                      : health?.database?.status === 'down'
                        ? 'DOWN'
                        : 'READY',
                  ok: health?.database?.status !== 'down',
                  payload: {
                    status: health?.database?.status ?? 'up',
                    latency: health?.database?.latencyMs !== undefined ? `${health.database.latencyMs}ms` : undefined,
                  },
                },
              },
              {
                key: 'ai',
                icon: Bot,
                iconClassName: 'bg-primary/10 text-primary',
                name: '9Router AI',
                description: aiHealth?.message || t('systemHealth.cards.aiFooter'),
                status: {
                  variant: aiHealth?.connected ? 'active' : 'destructive',
                  dotClassName: aiHealth?.connected ? OK_DOT : ERROR_DOT,
                  label: ai.isFetching
                    ? checking
                    : aiHealth?.connected
                      ? t('systemHealth.status.connected')
                      : t('systemHealth.status.disconnected'),
                },
                endpoint: aiHealth?.baseUrl ? aiHealth.baseUrl.replace(/^https?:\/\//, '') : '9router:20128',
                endpointTitle: aiHealth?.baseUrl || 'http://127.0.0.1:20128/v1',
                latency: formatLatency(aiHealth?.latencyMs),
                details: [
                  {
                    label: t('systemHealth.cards.models'),
                    value: aiHealth?.models
                      ? t('systemHealth.cards.modelCount', { count: aiHealth.models.length })
                      : '--',
                  },
                  ...(aiHealth?.defaultModel
                    ? [
                        {
                          label: t('systemHealth.cards.defaultModel'),
                          value: aiHealth.defaultModel,
                          title: aiHealth.defaultModel,
                        },
                      ]
                    : []),
                ],
                response: {
                  statusLabel: aiHealth?.connected ? 'HTTP 200' : 'OFFLINE',
                  ok: Boolean(aiHealth?.connected),
                  payload: {
                    connected: aiHealth?.connected ?? false,
                    modelsCount: aiHealth?.models?.length ?? 0,
                    defaultModel: aiHealth?.defaultModel || null,
                    message: aiHealth?.message ?? (ai.isFetching ? 'checking...' : 'offline'),
                    latency: `${aiHealth?.latencyMs ?? 0}ms`,
                    timestamp: aiHealth?.checkedAt ?? new Date().toISOString(),
                  },
                },
              },
            ]}
          />
        </div>
      )}
    </DashboardLayout>
  )
}
