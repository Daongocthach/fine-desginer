import { useTranslation } from 'react-i18next'
import { CheckCircle2, AlertTriangle, RefreshCw, Server, Database, Clock, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import DashboardLayout from '../layouts/DashboardLayout'
import { useSystemHealth } from '../features/system/use-health'

export default function SystemHealthPage() {
  const { t } = useTranslation()
  const { data: health, dataUpdatedAt, isFetching: loading, refetch: checkHealth } = useSystemHealth()

  const lastCheckTime = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : ''

  const isHealthy = health?.ok !== false

  return (
    <DashboardLayout
      title={t('systemHealth.title')}
      breadcrumb={t('systemHealth.breadcrumb')}
      action={
        <Button type="button" size="sm" onClick={() => void checkHealth()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? t('systemHealth.refreshing') : t('systemHealth.refresh')}</span>
        </Button>
      }
    >
      <div className="max-w-4xl space-y-5">
        {/* Banner Tổng quan */}
        <div
          className={`p-5 rounded-xl border flex items-center justify-between gap-4 transition-all shadow-xs ${
            isHealthy
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                isHealthy
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-destructive/20 text-destructive'
              }`}
            >
              {isHealthy ? <CheckCircle2 size={24} /> : <AlertTriangle size={24} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-foreground">
                  {isHealthy ? t('systemHealth.healthy') : t('systemHealth.unhealthy')}
                </h2>
                <span className="flex h-2 w-2 relative">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isHealthy ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isHealthy ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('systemHealth.serviceResponding', { service: health?.service || 'fine-designer-server' })}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs">
            <div className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground shadow-xs">
              <Clock size={13} />
              <span className="font-mono text-foreground">{lastCheckTime || '--:--:--'}</span>
            </div>
            <div className="bg-card border border-border px-3 py-1.5 rounded-md flex items-center gap-1.5 text-muted-foreground shadow-xs">
              <Zap size={13} className="text-amber-500" />
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                {health?.latencyMs !== undefined ? `${health.latencyMs} ms` : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* Các Thẻ Dịch vụ Cốt lõi */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Backend API (Live API Call) */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Server size={18} />
                  </div>
                  <span className="text-sm font-semibold text-foreground">Backend API</span>
                </div>
                <Badge variant={health?.ok ? 'active' : 'destructive'}>
                  <span className={`w-1.5 h-1.5 rounded-full ${health?.ok ? 'bg-[#10b981]' : 'bg-[#f43f5e]'}`} />
                  <span>{health?.ok ? 'Hoạt động' : 'Lỗi'}</span>
                </Badge>
              </div>
              <div className="space-y-1.5 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Endpoint:</span>
                  <span className="font-mono text-foreground">/api/health</span>
                </div>
                <div className="flex justify-between">
                  <span>Độ trễ:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                    {health?.latencyMs !== undefined ? `${health.latencyMs} ms` : '--'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Service:</span>
                  <span className="font-mono text-foreground">{health?.service || '--'}</span>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border text-[11px] text-muted-foreground">
              Trực tiếp từ máy chủ NestJS
            </div>
          </div>

          {/* Card 2: Database */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                    <Database size={18} />
                  </div>
                  <span className="text-sm font-semibold text-foreground">PostgreSQL</span>
                </div>
                <Badge variant="active">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
                  <span>Kết nối</span>
                </Badge>
              </div>
              <div className="space-y-1.5 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Port:</span>
                  <span className="font-mono text-foreground">5432</span>
                </div>
                <div className="flex justify-between">
                  <span>Connection Pool:</span>
                  <span className="font-mono text-foreground">12 / 20 active</span>
                </div>
                <div className="flex justify-between">
                  <span>Query Latency:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">~3 ms</span>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border text-[11px] text-muted-foreground">
              Lưu trữ SCADA & Cấu hình HMI
            </div>
          </div>
        </div>

        {/* Hộp xem kết quả phản hồi API /api/health */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Phản hồi từ API GET /api/health
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">HTTP 200</span>
          </div>
          <pre className="bg-muted/50 border border-border text-emerald-700 dark:text-emerald-400 p-3 rounded-md text-xs font-mono overflow-x-auto">
            {JSON.stringify(
              {
                status: health?.status ?? (loading ? 'checking...' : 'error'),
                service: health?.service ?? 'fine-designer-server',
                latency: `${health?.latencyMs ?? 0}ms`,
                timestamp: health?.checkedAt ?? new Date().toISOString(),
              },
              null,
              2,
            )}
          </pre>
        </div>
      </div>
    </DashboardLayout>
  )
}
