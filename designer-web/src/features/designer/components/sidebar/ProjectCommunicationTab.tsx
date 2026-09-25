import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Plus, RefreshCw, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import { OpcUaBrowserDialog } from '@/features/datasources/components/OpcUaBrowserDialog'
import { useCreateProjectDatasource, useProjectDatasources } from '@/features/datasources/use-datasources'
import { useProject } from '@/features/projects/use-projects'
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
  protocol: 'OPC_UA' | 'MODBUS_TCP' | 'TCP_IP' | 'MQTT'
  colorClass: string
  items: CommChildItem[]
}

const DEFAULT_PROTOCOL_GROUPS: CommProtocolGroup[] = [
  { id: 'opc-ua', name: 'OPC UA', protocol: 'OPC_UA', colorClass: 'text-blue-600', items: [] },
  {
    id: 'modbus',
    name: 'Modbus',
    protocol: 'MODBUS_TCP',
    colorClass: 'text-blue-600',
    items: [],
  },
  { id: 'tcp-ip', name: 'TCP/IP', protocol: 'TCP_IP', colorClass: 'text-blue-600', items: [] },
  { id: 'mqtt', name: 'MQTT', protocol: 'MQTT', colorClass: 'text-blue-600', items: [] },
]

const CONNECTION_DEFAULTS: Record<CommProtocolGroup['protocol'], { name: string; endpoint: string }> = {
  OPC_UA: { name: 'OPC UA Simulator', endpoint: 'opc.tcp://localhost:4840/FINE/Simulator' },
  MODBUS_TCP: { name: 'Modbus TCP', endpoint: 'tcp://localhost:502' },
  TCP_IP: { name: 'TCP/IP Connection', endpoint: 'tcp://localhost:9000' },
  MQTT: { name: 'MQTT Broker', endpoint: 'mqtt://localhost:1883' },
}

function normalizeConnectionName(value: string) {
  return value.normalize('NFKC').trim().toLowerCase()
}

function normalizeOpcUaEndpoint(value: string) {
  const endpoint = value.trim()
  try {
    const parsed = new URL(endpoint)
    if (parsed.protocol.toLowerCase() !== 'opc.tcp:') return endpoint
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `opc.tcp://${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return endpoint.replace(/\/+$/, '')
  }
}

export default function ProjectCommunicationTab({ projectId }: ProjectCommunicationTabProps) {
  const { t } = useTranslation()
  const datasourcesQuery = useProjectDatasources(projectId)
  const projectQuery = useProject(projectId)
  const projectDatasources = useMemo(() => datasourcesQuery.data ?? [], [datasourcesQuery.data])
  const loading = datasourcesQuery.isFetching
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedProtocol, setSelectedProtocol] = useState<CommProtocolGroup['protocol']>('OPC_UA')
  const [connectionName, setConnectionName] = useState('OPC UA Simulator')
  const [endpoint, setEndpoint] = useState('opc.tcp://localhost:4840/FINE/Simulator')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [browserModalOpen, setBrowserModalOpen] = useState(false)
  const [activeItem, setActiveItem] = useState<CommChildItem | null>(null)
  const createDatasource = useCreateProjectDatasource()
  const duplicateConnectionName = useMemo(() => {
    const nameKey = normalizeConnectionName(connectionName)
    return Boolean(
      nameKey && projectDatasources.some((datasource) => normalizeConnectionName(datasource.name) === nameKey),
    )
  }, [connectionName, projectDatasources])
  const duplicateOpcUaEndpoint = useMemo(() => {
    if (selectedProtocol !== 'OPC_UA' || !endpoint.trim()) return false
    const endpointKey = normalizeOpcUaEndpoint(endpoint)
    return projectDatasources.some((datasource) => {
      if (datasource.type.toUpperCase() !== 'OPC_UA') return false
      const configuredEndpoint = datasource.config?.endpoint ?? datasource.config?.endpointUrl
      return typeof configuredEndpoint === 'string' && normalizeOpcUaEndpoint(configuredEndpoint) === endpointKey
    })
  }, [endpoint, projectDatasources, selectedProtocol])

  const openCreateConnection = (protocol: CommProtocolGroup['protocol']) => {
    const defaults = CONNECTION_DEFAULTS[protocol]
    setSelectedProtocol(protocol)
    setConnectionName(defaults.name)
    setEndpoint(defaults.endpoint)
    setCreateOpen(true)
  }

  const createConnection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = connectionName.trim()
    const targetEndpoint = endpoint.trim()
    if (!name || !targetEndpoint.includes('://')) return
    if (duplicateConnectionName) {
      toast.error('Tên kết nối đã tồn tại trong project.')
      return
    }
    if (duplicateOpcUaEndpoint) {
      toast.error('Đường dẫn OPC UA đã tồn tại trong project.')
      return
    }

    try {
      const result = await createDatasource.mutateAsync({
        projectId,
        datasource: {
          name,
          externalId: `${selectedProtocol.toLowerCase()}-${Date.now()}`,
          type: selectedProtocol,
          config: {
            endpoint: targetEndpoint,
            ...(selectedProtocol === 'OPC_UA'
              ? {
                  securityMode: 'None',
                  securityPolicy: 'None',
                  authentication: { type: 'anonymous' },
                }
              : {}),
          },
        },
      })
      setCreateOpen(false)
      if (result.connection.connected) {
        toast.success('Đã tạo và kiểm tra kết nối thành công')
      } else if (!result.connection.supported) {
        toast.success('Đã tạo kết nối; chức năng kiểm tra loại này đang được phát triển')
      } else {
        toast.warning('Đã tạo kết nối nhưng server chưa phản hồi')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể tạo kết nối OPC UA')
    }
  }

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  const protocolGroups = useMemo(() => {
    return DEFAULT_PROTOCOL_GROUPS.map((group) => {
      const matchedDatasources = projectDatasources.filter((ds) => {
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
          (cfg?.host as string | undefined) || (cfg?.endpoint as string | undefined) || (cfg?.url as string | undefined)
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
        items: realItems,
      }
    })
  }, [projectDatasources])

  // Filter by search query
  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return protocolGroups

    return protocolGroups
      .map((group) => {
        const matchGroup = group.name.toLowerCase().includes(q)
        const filteredItems = group.items.filter(
          (item) => item.name.toLowerCase().includes(q) || (item.endpoint && item.endpoint.toLowerCase().includes(q)),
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
  const activeDatasource = projectDatasources.find((datasource) => datasource.id === activeItem?.datasourceId) ?? null
  const projectPermission = projectQuery.data?.accessPermission
  const canCreateTag = projectPermission === 'EDIT' || projectPermission === 'ADMIN'
  const canManageConnections = projectPermission === 'ADMIN'

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#090f1b]">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-700/50 dark:bg-[#0d1524]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-white">
            {t('designer.sidebar.communication', 'Communication')}
          </span>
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

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto max-w-md rounded-xl dark:border-slate-700/60 dark:bg-[#0b1321] dark:shadow-black/60">
          <form onSubmit={createConnection}>
            <DialogHeader className="dark:border-slate-700/50">
              <DialogTitle>
                Thêm kết nối {DEFAULT_PROTOCOL_GROUPS.find((g) => g.protocol === selectedProtocol)?.name}
              </DialogTitle>
              <DialogDescription>Tạo datasource mới cho project hiện tại.</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-5">
              <div className="space-y-2">
                <Label htmlFor="connection-protocol">Giao thức</Label>
                <Select value={selectedProtocol} disabled>
                  <SelectTrigger
                    id="connection-protocol"
                    className="dark:border-slate-700/70 dark:bg-[#0f192a] dark:text-slate-300"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OPC_UA">OPC UA</SelectItem>
                    <SelectItem value="MODBUS_TCP">Modbus</SelectItem>
                    <SelectItem value="TCP_IP">TCP/IP</SelectItem>
                    <SelectItem value="MQTT">MQTT</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="connection-name">Tên kết nối</Label>
                <Input
                  id="connection-name"
                  value={connectionName}
                  onChange={(event) => setConnectionName(event.target.value)}
                  placeholder="OPC UA Simulator"
                  required
                  maxLength={150}
                  aria-invalid={duplicateConnectionName}
                  className="dark:border-slate-700/70 dark:bg-[#0f192a] dark:focus-visible:border-sky-500/70 dark:focus-visible:ring-sky-500/15"
                />
                {duplicateConnectionName && (
                  <p className="text-xs text-destructive" role="alert">
                    Tên kết nối đã tồn tại trong project.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="connection-endpoint">Endpoint</Label>
                <Input
                  id="connection-endpoint"
                  value={endpoint}
                  onChange={(event) => setEndpoint(event.target.value)}
                  placeholder={CONNECTION_DEFAULTS[selectedProtocol].endpoint}
                  required
                  pattern="[a-zA-Z][a-zA-Z0-9+.-]*://.+"
                  aria-invalid={duplicateOpcUaEndpoint}
                  className="font-mono dark:border-slate-700/70 dark:bg-[#0f192a] dark:focus-visible:border-sky-500/70 dark:focus-visible:ring-sky-500/15"
                />
                {duplicateOpcUaEndpoint ? (
                  <p className="text-xs text-destructive" role="alert">
                    Đường dẫn OPC UA đã tồn tại trong project.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {selectedProtocol === 'OPC_UA'
                      ? 'OPC UA local dùng Anonymous, Security None.'
                      : 'Nhập địa chỉ server theo giao thức đã chọn.'}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="dark:border-slate-700/50">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={createDatasource.isPending || duplicateConnectionName || duplicateOpcUaEndpoint}
              >
                {createDatasource.isPending ? 'Đang kết nối...' : 'Tạo kết nối'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Search Input */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-700/50 dark:bg-[#0b1220]">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm protocol, client..."
            className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500/20 dark:border-slate-700/60 dark:bg-[#0f192a] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-sky-500/70 dark:focus-visible:ring-sky-500/15"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>

      {/* Tree Hierarchy Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {datasourcesQuery.isError ? (
          <div className="py-8 text-center text-xs text-rose-600 dark:text-rose-400" role="alert">
            {datasourcesQuery.error instanceof Error ? datasourcesQuery.error.message : 'Không thể tải datasource.'}
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            {search ? `Không tìm thấy kết nối phù hợp với "${search}"` : 'Project chưa có datasource.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredGroups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] ?? false

              return (
                <div key={group.id} className="select-none">
                  {/* Parent / Protocol Level */}
                  <div className="group flex w-full items-center rounded-md transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/50">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => toggleGroup(group.id)}
                      className="h-auto min-h-8 min-w-0 flex-1 justify-start gap-2 px-1.5 py-1 text-left whitespace-normal hover:bg-transparent dark:hover:bg-transparent"
                    >
                      <span className="shrink-0 text-slate-700 transition-transform dark:text-slate-300">
                        {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                      </span>
                      <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-sm font-bold tracking-tight text-[#0f2b5c] dark:text-sky-300">
                        {group.name}
                      </span>
                    </Button>
                    <span className="ml-auto shrink-0 rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                      {group.items.length}
                    </span>
                    {canManageConnections && (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        onClick={() => openCreateConnection(group.protocol)}
                        className="mx-1 shrink-0 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
                        title={`Thêm kết nối ${group.name}`}
                        aria-label={`Thêm kết nối ${group.name}`}
                      >
                        <Plus size={14} />
                      </Button>
                    )}
                  </div>

                  {/* Children Items with Tree Line */}
                  {!isCollapsed && (
                    <div className="relative mt-1 ml-3.5 pl-4 space-y-1">
                      {group.items.map((item, itemIndex) => {
                        const isSelected = selectedItemId === item.id
                        const isOnline = item.status === 'ONLINE'
                        const isLast = itemIndex === group.items.length - 1

                        return (
                          <Button
                            key={item.id}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setSelectedItemId(item.id)
                              if (group.protocol !== 'OPC_UA') {
                                toast.info(`Duyệt dữ liệu ${group.name} chưa được hỗ trợ.`)
                                return
                              }
                              setActiveItem(item)
                              setBrowserModalOpen(true)
                            }}
                            className={cn(
                              'group relative h-auto w-full items-start justify-start gap-2.5 rounded-none bg-transparent px-2 py-1.5 text-left shadow-none whitespace-normal hover:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent',
                              isSelected
                                ? 'text-blue-700 dark:text-sky-300'
                                : 'text-slate-800 hover:text-blue-700 dark:text-slate-200 dark:hover:text-sky-300',
                            )}
                          >
                            {/* Vertical Line Connector (upper half) */}
                            <span
                              className={cn(
                                'pointer-events-none absolute -left-[17px] w-0.5 bg-slate-200/90 dark:bg-slate-800',
                                itemIndex === 0 ? 'top-0 h-3.5' : '-top-1 h-[18px]',
                              )}
                            />
                            {/* Vertical Line Connector (lower half - ends at dot on last item) */}
                            {!isLast && (
                              <span className="pointer-events-none absolute -left-[17px] top-3.5 -bottom-1 w-0.5 bg-slate-200/90 dark:bg-slate-800" />
                            )}

                            {/* Horizontal Branch Connector with Circular Dot */}
                            <span className="pointer-events-none absolute -left-[17px] top-3.5 -translate-y-1/2 flex items-center">
                              <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full border border-white shadow-2xs dark:border-[#080e1a]',
                                  isOnline
                                    ? 'bg-emerald-500 ring-2 ring-emerald-400/40'
                                    : 'bg-slate-300 dark:bg-slate-600',
                                )}
                                title={isOnline ? 'Online' : 'Offline'}
                              />
                            </span>

                            <span className="flex min-w-0 flex-1 flex-col pl-0.5">
                              <span className="min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere] text-xs font-semibold text-[#0f2b5c] dark:text-sky-200">
                                {item.name}
                              </span>
                              {item.endpoint && (
                                <span className="mt-0.5 block min-w-0 w-full whitespace-normal break-all font-mono text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                                  {item.endpoint}
                                </span>
                              )}
                            </span>

                            <ChevronRight
                              size={16}
                              className="mt-0.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-sky-400"
                            />
                          </Button>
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

      <OpcUaBrowserDialog
        datasource={browserModalOpen ? activeDatasource : null}
        projectId={projectId}
        canCreateTag={canCreateTag}
        onClose={() => {
          setBrowserModalOpen(false)
          setActiveItem(null)
        }}
      />
    </div>
  )
}
