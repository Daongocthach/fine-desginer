import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cable, ExternalLink, Plus, RefreshCw, Search, Wifi, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { datasourcesApi } from '@/api/datasources.api'
import type { Datasource } from '@/features/datasources/datasource.types'
import { cn } from '@/lib/utils'

export interface ProjectCommunicationTabProps {
  projectId: string
}

function getProtocolBadgeStyle(type?: string | null) {
  const upper = (type || '').toUpperCase()
  if (upper.includes('OPC')) {
    return 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400 dark:border-blue-500/30'
  }
  if (upper.includes('MODBUS')) {
    return 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400 dark:border-amber-500/30'
  }
  if (upper.includes('MQTT')) {
    return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30'
  }
  if (upper.includes('SQL') || upper.includes('DATA') || upper.includes('POSTGRES')) {
    return 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:text-indigo-400 dark:border-indigo-500/30'
  }
  return 'bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-400 dark:border-slate-500/30'
}

export default function ProjectCommunicationTab({ projectId }: ProjectCommunicationTabProps) {
  const [datasources, setDatasources] = useState<Datasource[]>([])
  const [loading, setLoading] = useState(true)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const loadDataSources = useCallback(async () => {
    setLoading(true)
    try {
      const list = await datasourcesApi.list()
      const projectDatasources = list.filter(
        (item) => item.projectId === projectId || item.gateway?.projectId === projectId,
      )
      setDatasources(projectDatasources.length > 0 ? projectDatasources : list)
    } catch {
      setDatasources([])
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDataSources(), 0)
    return () => window.clearTimeout(timer)
  }, [loadDataSources])

  const handleTestConnection = async (id: string, name: string) => {
    setTestingId(id)
    try {
      const res = await datasourcesApi.testConnection(id)
      if (res.connected) {
        toast.success(`Kết nối tới "${name}" thành công!`)
      } else {
        toast.error(`Kết nối "${name}": ${res.message || 'Không thể phản hồi.'}`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi khi kiểm tra kết nối.')
    } finally {
      setTestingId(null)
    }
  }

  // Lọc datasources theo từ khóa tìm kiếm
  const filteredDatasources = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return datasources
    return datasources.filter(
      (ds) =>
        ds.name.toLowerCase().includes(q) ||
        (ds.type || '').toLowerCase().includes(q) ||
        (ds.gateway?.name || '').toLowerCase().includes(q),
    )
  }, [datasources, search])

  return (
    <div className="flex h-full flex-col">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Cable size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Communication</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {datasources.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadDataSources()}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới kết nối"
            aria-label="Làm mới kết nối"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
          <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs">
            <Link to={`/projects/${projectId}/data-sources`}>
              <Plus size={12} />
              <span>Thêm</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Search Input (chỉ hiện khi có dữ liệu hoặc đang search) */}
      {(datasources.length > 0 || search) && (
        <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kết nối theo tên, protocol..."
              className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {loading && datasources.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <RefreshCw size={18} className="animate-spin text-blue-500 mb-2" />
            <span className="text-xs">Đang tải kết nối...</span>
          </div>
        ) : datasources.length === 0 ? (
          /* Empty state: Không có data source nào */
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-slate-50/50 px-4 py-8 text-center dark:border-slate-800 dark:bg-slate-900/20">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 mb-3">
              <Cable size={20} />
            </div>
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Chưa có Data Source nào</h4>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-[200px]">
              Thêm kết nối OPC UA, Modbus, MQTT hoặc Database cho dự án.
            </p>
            <Button asChild size="sm" className="mt-3.5 h-7 gap-1 px-3 text-xs">
              <Link to={`/projects/${projectId}/data-sources`}>
                <Plus size={12} />
                <span>Thêm Data Source</span>
              </Link>
            </Button>
          </div>
        ) : filteredDatasources.length === 0 ? (
          /* Không tìm thấy kết quả theo từ khóa */
          <div className="py-8 text-center text-xs text-slate-400">Không tìm thấy kết nối phù hợp với "{search}"</div>
        ) : (
          /* Danh sách Data Sources thực tế */
          <div className="space-y-2">
            {filteredDatasources.map((ds) => {
              const isOnline = ds.status === 'ONLINE' || ds.status === 'CONNECTED'
              const isTesting = testingId === ds.id
              const badgeStyle = getProtocolBadgeStyle(ds.type)

              return (
                <div
                  key={ds.id}
                  className="rounded-lg border border-slate-200/90 bg-white p-2.5 shadow-2xs transition-all hover:border-blue-400/50 dark:border-slate-800 dark:bg-[#0c1629] dark:hover:border-blue-500/40"
                >
                  {/* Top row: Status indicator, Name, Protocol Badge */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          isOnline
                            ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50 ring-2 ring-emerald-500/20'
                            : 'bg-slate-300 dark:bg-slate-600',
                        )}
                        title={isOnline ? 'Online' : 'Offline'}
                      />
                      <span
                        className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200"
                        title={ds.name}
                      >
                        {ds.name}
                      </span>
                    </div>

                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-0.2 font-mono text-[9px] font-semibold uppercase',
                        badgeStyle,
                      )}
                    >
                      {ds.type || 'PROTOCOL'}
                    </span>
                  </div>

                  {/* Bottom row: Gateway/Info + Quick Actions */}
                  <div className="mt-2 flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-[10px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-1 min-w-0 truncate">
                      {isOnline ? (
                        <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <Wifi size={11} />
                          <span>Online</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                          <WifiOff size={11} />
                          <span>Offline</span>
                        </span>
                      )}
                      {ds.gateway?.name && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="truncate" title={ds.gateway.name}>
                            {ds.gateway.name}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleTestConnection(ds.id, ds.name)}
                        disabled={isTesting}
                        className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
                        title="Kiểm tra kết nối"
                      >
                        <RefreshCw size={9} className={cn(isTesting && 'animate-spin')} />
                        <span>{isTesting ? 'Test...' : 'Test'}</span>
                      </button>

                      <Link
                        to={`/projects/${projectId}/data-sources`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Mở cấu hình"
                        aria-label="Mở cấu hình Data Source"
                      >
                        <ExternalLink size={11} />
                      </Link>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
