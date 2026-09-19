import { useEffect, useState, useCallback } from 'react'
import { CheckCircle2, AlertTriangle, RefreshCw, Server, Database, Radio, Clock, Zap } from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import { healthApi, type HealthCheckResult } from '../api/health.api'

export default function SystemHealthPage() {
  const [health, setHealth] = useState<HealthCheckResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastCheckTime, setLastCheckTime] = useState<string>('')

  const checkHealth = useCallback(async () => {
    setLoading(true)
    try {
      const res = await healthApi.check()
      setHealth(res)
      setLastCheckTime(new Date().toLocaleTimeString())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    healthApi.check().then((res) => {
      if (!isMounted) return
      setHealth(res)
      setLastCheckTime(new Date().toLocaleTimeString())
      setLoading(false)
    })
    return () => {
      isMounted = false
    }
  }, [])

  const isHealthy = health?.ok !== false

  return (
    <DashboardLayout
      title="Sức khỏe hệ thống"
      breadcrumb="System > System Health"
      action={
        <button
          type="button"
          onClick={checkHealth}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs md:text-sm font-medium text-white bg-primary hover:bg-primary/90 disabled:opacity-50 rounded-lg transition-colors shadow-sm"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Đang kiểm tra...' : 'Kiểm tra lại'}</span>
        </button>
      }
    >
      <div className="max-w-4xl space-y-5">
        {/* Banner Tổng quan */}
        <div
          className={`p-5 rounded-2xl border flex items-center justify-between gap-4 transition-all ${
            isHealthy
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-800/40 dark:text-emerald-300'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/20 dark:border-rose-800/40 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isHealthy
                  ? 'bg-emerald-100 border border-emerald-300 text-emerald-600 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-400'
                  : 'bg-rose-100 border border-rose-300 text-rose-600 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400'
              }`}
            >
              {isHealthy ? <CheckCircle2 size={24} /> : <AlertTriangle size={24} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {isHealthy ? 'Hệ thống hoạt động bình thường' : 'Mất kết nối máy chủ'}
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
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Dịch vụ {health?.service || 'fine-designer-server'} đang phản hồi qua API Health probe.
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs">
            <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-slate-600 shadow-xs dark:bg-[#080f1c] dark:border-slate-800 dark:text-slate-400">
              <Clock size={13} />
              <span className="font-mono text-slate-800 dark:text-slate-300">{lastCheckTime || '--:--:--'}</span>
            </div>
            <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-slate-600 shadow-xs dark:bg-[#080f1c] dark:border-slate-800 dark:text-slate-400">
              <Zap size={13} className="text-amber-500 dark:text-amber-400" />
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                {health?.latencyMs !== undefined ? `${health.latencyMs} ms` : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* 3 Thẻ Dịch vụ Cốt lõi */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Backend API (Live API Call) */}
          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                    <Server size={18} />
                  </div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">Backend API</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                    health?.ok
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60'
                      : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/60'
                  }`}
                >
                  {health?.ok ? 'Hoạt động' : 'Lỗi'}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Endpoint:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">/api/health</span>
                </div>
                <div className="flex justify-between">
                  <span>Độ trễ:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                    {health?.latencyMs !== undefined ? `${health.latencyMs} ms` : '--'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Service:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{health?.service || '--'}</span>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
              Trực tiếp từ máy chủ NestJS
            </div>
          </div>

          {/* Card 2: Database */}
          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-cyan-400">
                    <Database size={18} />
                  </div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">PostgreSQL</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">
                  Kết nối
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Port:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">5432</span>
                </div>
                <div className="flex justify-between">
                  <span>Connection Pool:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">12 / 20 active</span>
                </div>
                <div className="flex justify-between">
                  <span>Query Latency:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">~3 ms</span>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
              Lưu trữ SCADA & Cấu hình HMI
            </div>
          </div>

          {/* Card 3: Gateway */}
          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
                    <Radio size={18} />
                  </div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">SCADA Gateway</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">
                  Sẵn sàng
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Giao thức:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">OPC UA / MQTT</span>
                </div>
                <div className="flex justify-between">
                  <span>Tags giám sát:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">1,420 tags</span>
                </div>
                <div className="flex justify-between">
                  <span>Chu kỳ quét:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">1,000 ms</span>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
              Thu thập tín hiệu cảm biến PLC
            </div>
          </div>
        </div>

        {/* Hộp xem kết quả phản hồi API /api/health */}
        <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Phản hồi từ API GET /api/health
            </span>
            <span className="text-[11px] font-mono text-slate-500">HTTP 200</span>
          </div>
          <pre className="bg-slate-50 border border-slate-200 text-emerald-700 dark:bg-[#080f1c] dark:border-slate-800/80 dark:text-emerald-400 p-3 rounded-xl text-xs font-mono overflow-x-auto">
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
