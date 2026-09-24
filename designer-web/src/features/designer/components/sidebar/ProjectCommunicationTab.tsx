import { useMemo, useState } from 'react'
import {
  Activity,
  Cable,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { useDatasources, useTestDatasourceConnection } from '@/features/datasources/use-datasources'
import { cn } from '@/lib/utils'

export interface ProjectCommunicationTabProps {
  projectId: string
}

interface CommChildItem {
  id: string
  name: string
  status: 'ONLINE' | 'OFFLINE'
  endpoint?: string
  isMock?: boolean
  datasourceId?: string
}

interface CommProtocolGroup {
  id: string
  name: string
  protocol: string
  icon: typeof Activity
  colorClass: string
  items: CommChildItem[]
}

const DEFAULT_PROTOCOL_GROUPS: CommProtocolGroup[] = [
  {
    id: 'opc-ua',
    name: 'OPC UA',
    protocol: 'OPC UA',
    icon: Activity,
    colorClass: 'text-blue-600 dark:text-blue-400',
    items: [
      {
        id: 'opc-internal-a',
        name: 'internal-a',
        status: 'ONLINE',
        endpoint: 'opc.tcp://192.168.1.10:4840',
        isMock: true,
      },
      {
        id: 'opc-internal-b',
        name: 'internal-b',
        status: 'ONLINE',
        endpoint: 'opc.tcp://192.168.1.11:4840',
        isMock: true,
      },
      {
        id: 'opc-internal-c',
        name: 'internal-c',
        status: 'OFFLINE',
        endpoint: 'opc.tcp://192.168.1.12:4840',
        isMock: true,
      },
    ],
  },
  {
    id: 'modbus',
    name: 'Modbus',
    protocol: 'Modbus',
    icon: Activity,
    colorClass: 'text-blue-600 dark:text-blue-400',
    items: [
      {
        id: 'modbus-internal-a',
        name: 'internal-a',
        status: 'ONLINE',
        endpoint: '192.168.1.20:502',
        isMock: true,
      },
      {
        id: 'modbus-internal-b',
        name: 'internal-b',
        status: 'ONLINE',
        endpoint: '192.168.1.21:502',
        isMock: true,
      },
      {
        id: 'modbus-internal-c',
        name: 'internal-c',
        status: 'ONLINE',
        endpoint: '192.168.1.22:502',
        isMock: true,
      },
    ],
  },
  {
    id: 'tcp-ip',
    name: 'TCP/IP',
    protocol: 'TCP/IP',
    icon: Activity,
    colorClass: 'text-blue-600 dark:text-blue-400',
    items: [
      {
        id: 'tcp-internal-a',
        name: 'internal-a',
        status: 'ONLINE',
        endpoint: 'tcp://192.168.1.30:8000',
        isMock: true,
      },
      {
        id: 'tcp-internal-b',
        name: 'internal-b',
        status: 'ONLINE',
        endpoint: 'tcp://192.168.1.31:9000',
        isMock: true,
      },
      {
        id: 'tcp-internal-c',
        name: 'internal-c',
        status: 'OFFLINE',
        endpoint: 'tcp://192.168.1.32:9100',
        isMock: true,
      },
    ],
  },
  {
    id: 'mqtt',
    name: 'MQTT',
    protocol: 'MQTT',
    icon: Activity,
    colorClass: 'text-blue-600 dark:text-blue-400',
    items: [
      {
        id: 'mqtt-internal-a',
        name: 'internal-a',
        status: 'ONLINE',
        endpoint: 'mqtt://broker.scada.local:1883',
        isMock: true,
      },
      {
        id: 'mqtt-internal-b',
        name: 'internal-b',
        status: 'ONLINE',
        endpoint: 'mqtt://192.168.1.41:1883',
        isMock: true,
      },
      {
        id: 'mqtt-internal-c',
        name: 'internal-c',
        status: 'ONLINE',
        endpoint: 'mqtts://cloud.fine.io:8883',
        isMock: true,
      },
    ],
  },
]

export default function ProjectCommunicationTab({ projectId }: ProjectCommunicationTabProps) {
  const datasourcesQuery = useDatasources()
  const testConnection = useTestDatasourceConnection()
  const allDatasources = datasourcesQuery.data ?? []
  const projectDatasources = allDatasources.filter(
    (item) => item.projectId === projectId || item.gateway?.projectId === projectId,
  )
  const actualDatasources = projectDatasources.length > 0 ? projectDatasources : allDatasources
  const loading = datasourcesQuery.isFetching
  const [search, setSearch] = useState('')
  const [selectedItemId, setSelectedItemId] = useState<string | null>('opc-internal-a')
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  // Merge real data sources into groups if available
  const protocolGroups = useMemo(() => {
    return DEFAULT_PROTOCOL_GROUPS.map((group) => {
      const matchedDatasources = actualDatasources.filter((ds) => {
        const type = (ds.type || '').toUpperCase()
        if (group.id === 'opc-ua') return type.includes('OPC')
        if (group.id === 'modbus') return type.includes('MODBUS')
        if (group.id === 'tcp-ip') return type.includes('TCP') || type.includes('SOCKET')
        if (group.id === 'mqtt') return type.includes('MQTT')
        return false
      })

      const realItems: CommChildItem[] = matchedDatasources.map((ds) => {
        const cfg = ds.config as Record<string, unknown> | null | undefined
        const host =
          (cfg?.host as string | undefined) ||
          (cfg?.endpoint as string | undefined) ||
          (cfg?.url as string | undefined)
        const port = cfg?.port ? String(cfg.port) : ''
        const endpoint = host ? (port ? `${host}:${port}` : host) : undefined

        return {
          id: `real-${ds.id}`,
          name: ds.name,
          status: ds.status === 'ONLINE' || ds.status === 'CONNECTED' ? 'ONLINE' : 'OFFLINE',
          endpoint,
          datasourceId: ds.id,
          isMock: false,
        }
      })

      return {
        ...group,
        items: [...group.items, ...realItems],
      }
    })
  }, [actualDatasources])

  // Filter by search query
  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return protocolGroups

    return protocolGroups
      .map((group) => {
        const matchGroup = group.name.toLowerCase().includes(q)
        const filteredItems = group.items.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.endpoint && item.endpoint.toLowerCase().includes(q)),
        )

        if (matchGroup) return group
        return {
          ...group,
          items: filteredItems,
        }
      })
      .filter((group) => group.items.length > 0)
  }, [protocolGroups, search])

  const totalClients = useMemo(() => {
    return protocolGroups.reduce((acc, g) => acc + g.items.length, 0)
  }, [protocolGroups])

  const handleTestConnection = async (item: CommChildItem, groupName: string) => {
    if (item.datasourceId) {
      try {
        const res = await testConnection.mutateAsync(item.datasourceId)
        if (res.connected) {
          toast.success(`Kết nối tới "${item.name}" thành công!`)
        } else {
          toast.error(`Kết nối "${item.name}": ${res.message || 'Không thể phản hồi.'}`)
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Lỗi khi kiểm tra kết nối.')
      }
      return
    }

    // Mock response
    if (item.status === 'ONLINE') {
      toast.success(`[${groupName}] "${item.name}" (${item.endpoint || ''}) đang hoạt động! Ping: 14ms`)
    } else {
      toast.error(`[${groupName}] Không thể kết nối tới "${item.name}" (${item.endpoint || 'Offline'})`)
    }
  }

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Cable size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Communication</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {totalClients}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void datasourcesQuery.refetch()}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới kết nối"
            aria-label="Làm mới kết nối"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Search Input */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm protocol, client..."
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

      {/* Tree Hierarchy Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 font-sans">
        {filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Không tìm thấy kết nối phù hợp với "{search}"
          </div>
        ) : (
          <div className="space-y-4">
            {filteredGroups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] ?? false
              const GroupIcon = group.icon

              return (
                <div key={group.id} className="select-none">
                  {/* Parent / Protocol Level with Activity Icon */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="group flex w-full items-center gap-2 rounded-md py-1 px-1.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
                  >
                    <span className="text-slate-700 transition-transform dark:text-slate-300">
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    </span>
                    <GroupIcon size={18} className="text-[#0284c7] shrink-0" />
                    <span className="text-sm font-bold tracking-tight text-[#0f2b5c] dark:text-sky-300">
                      {group.name}
                    </span>
                    <span className="ml-auto rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                      {group.items.length}
                    </span>
                  </button>

                  {/* Children Items with Tree Line */}
                  {!isCollapsed && (
                    <div className="relative mt-1 ml-3.5 pl-4 border-l-2 border-slate-200/90 dark:border-slate-800 space-y-1">
                      {group.items.map((item) => {
                        const isSelected = selectedItemId === item.id
                        const isOnline = item.status === 'ONLINE'

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              setSelectedItemId(item.id)
                              void handleTestConnection(item, group.name)
                            }}
                            className={cn(
                              'group relative flex cursor-pointer items-center justify-between gap-2.5 rounded-lg py-1.5 px-2 transition-all',
                              isSelected
                                ? 'bg-blue-50/90 text-blue-950 dark:bg-[#102347] dark:text-blue-100'
                                : 'text-slate-800 hover:bg-slate-100/60 dark:text-slate-200 dark:hover:bg-slate-850/50',
                            )}
                          >
                            {/* Horizontal Branch Connector with Circular Dot */}
                            <span className="absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center">
                              <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full border border-white shadow-2xs dark:border-[#080e1a]',
                                  isOnline ? 'bg-blue-500 ring-1 ring-blue-400/40' : 'bg-slate-300 dark:bg-slate-600',
                                )}
                              />
                            </span>

                            {/* Column: Tên kết nối + Đường dẫn bên dưới (không overclips) */}
                            <div className="flex flex-col min-w-0 flex-1 pl-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#0f2b5c] dark:text-sky-200 break-all">
                                  {item.name}
                                </span>
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 shrink-0 rounded-full',
                                    isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
                                  )}
                                  title={isOnline ? 'Online' : 'Offline'}
                                />
                              </div>
                              {item.endpoint && (
                                <span className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all leading-tight">
                                  {item.endpoint}
                                </span>
                              )}
                            </div>

                            {/* Icon Chevron Right Horizontal ở bên phải cuối card */}
                            <ChevronRight
                              size={16}
                              className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-sky-400"
                            />
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
