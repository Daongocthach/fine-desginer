import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import { OpcUaBrowserDialog } from '@/features/datasources/components/OpcUaBrowserDialog'
import {
  useCreateProjectDatasource,
  useAttachProjectDatasource,
  useDatasourceLibrary,
  useDatasourceConnectionStatuses,
  useDeleteProjectDatasource,
  useProjectDatasources,
  useUpdateProjectDatasource,
} from '@/features/datasources/use-datasources'
import type { Datasource } from '@/features/datasources/datasource.types'
import { useProject } from '@/features/projects/use-projects'
import { cn } from '@/lib/utils'

export interface ProjectCommunicationTabProps {
  projectId: string
}

interface CommChildItem {
  id: string
  name: string
  status: 'CONNECTED' | 'DISCONNECTED' | 'UNKNOWN'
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

function normalizeConnectionEndpoint(value: string) {
  const endpoint = value.trim()
  try {
    const parsed = new URL(endpoint)
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return endpoint.replace(/\/+$/, '').toLowerCase()
  }
}

export default function ProjectCommunicationTab({ projectId }: ProjectCommunicationTabProps) {
  const { t } = useTranslation()
  const datasourcesQuery = useProjectDatasources(projectId)
  const projectQuery = useProject(projectId)
  const projectDatasources = useMemo(() => datasourcesQuery.data ?? [], [datasourcesQuery.data])
  const datasourceIds = useMemo(() => projectDatasources.map((datasource) => datasource.id), [projectDatasources])
  const connectionStatusesQuery = useDatasourceConnectionStatuses(datasourceIds)
  const loading = datasourcesQuery.isFetching || connectionStatusesQuery.isFetching
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [reuseOpen, setReuseOpen] = useState(false)
  const [editingDatasource, setEditingDatasource] = useState<Datasource | null>(null)
  const [deletingDatasource, setDeletingDatasource] = useState<Datasource | null>(null)
  const [selectedProtocol, setSelectedProtocol] = useState<CommProtocolGroup['protocol']>('OPC_UA')
  const [connectionName, setConnectionName] = useState('OPC UA Simulator')
  const [endpoint, setEndpoint] = useState('opc.tcp://localhost:4840/FINE/Simulator')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [browserModalOpen, setBrowserModalOpen] = useState(false)
  const [activeItem, setActiveItem] = useState<CommChildItem | null>(null)
  const createDatasource = useCreateProjectDatasource()
  const datasourceLibrary = useDatasourceLibrary(reuseOpen)
  const attachDatasource = useAttachProjectDatasource()
  const updateDatasource = useUpdateProjectDatasource()
  const deleteDatasource = useDeleteProjectDatasource()
  const duplicateConnectionName = useMemo(() => {
    const nameKey = normalizeConnectionName(connectionName)
    return Boolean(
      nameKey &&
      projectDatasources.some(
        (datasource) => datasource.id !== editingDatasource?.id && normalizeConnectionName(datasource.name) === nameKey,
      ),
    )
  }, [connectionName, editingDatasource?.id, projectDatasources])
  const duplicateEndpoint = useMemo(() => {
    if (!endpoint.trim()) return false
    const endpointKey = normalizeConnectionEndpoint(endpoint)
    return projectDatasources.some((datasource) => {
      if (datasource.id === editingDatasource?.id) return false
      const configuredEndpoint = datasource.config?.endpoint ?? datasource.config?.endpointUrl ?? datasource.config?.url
      return typeof configuredEndpoint === 'string' && normalizeConnectionEndpoint(configuredEndpoint) === endpointKey
    })
  }, [editingDatasource?.id, endpoint, projectDatasources])

  const openCreateConnection = (protocol: CommProtocolGroup['protocol']) => {
    const defaults = CONNECTION_DEFAULTS[protocol]
    setSelectedProtocol(protocol)
    setConnectionName(defaults.name)
    setEndpoint(defaults.endpoint)
    setEditingDatasource(null)
    setCreateOpen(true)
  }

  const openEditConnection = (datasource: Datasource) => {
    const protocol = datasource.type.toUpperCase() as CommProtocolGroup['protocol']
    const configuredEndpoint = datasource.config?.endpoint ?? datasource.config?.endpointUrl ?? datasource.config?.url
    setSelectedProtocol(protocol)
    setConnectionName(datasource.name)
    setEndpoint(typeof configuredEndpoint === 'string' ? configuredEndpoint : '')
    setEditingDatasource(datasource)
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
    if (duplicateEndpoint) {
      toast.error('Đường dẫn kết nối đã tồn tại trong project.')
      return
    }

    try {
      if (editingDatasource) {
        await updateDatasource.mutateAsync({
          projectId,
          id: editingDatasource.id,
          datasource: { name, config: { endpoint: targetEndpoint } },
        })
        setCreateOpen(false)
        setEditingDatasource(null)
        toast.success('Đã cập nhật kết nối')
        return
      }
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
      toast.error(error instanceof Error ? error.message : 'Không thể lưu kết nối')
    }
  }

  const removeConnection = async () => {
    if (!deletingDatasource) return
    try {
      await deleteDatasource.mutateAsync({ projectId, id: deletingDatasource.id })
      if (activeItem?.datasourceId === deletingDatasource.id) {
        setBrowserModalOpen(false)
        setActiveItem(null)
      }
      setDeletingDatasource(null)
      toast.success('Đã xóa kết nối')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể xóa kết nối')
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
        const connectionStatus = connectionStatusesQuery.data?.[ds.id]
        const host =
          (cfg?.host as string | undefined) || (cfg?.endpoint as string | undefined) || (cfg?.url as string | undefined)
        const port = cfg?.port ? String(cfg.port) : ''
        const endpoint = host ? (port ? `${host}:${port}` : host) : undefined

        return {
          id: `real-${ds.id}`,
          name: ds.name,
          status:
            !connectionStatus || !connectionStatus.supported
              ? 'UNKNOWN'
              : connectionStatus.connected
                ? 'CONNECTED'
                : 'DISCONNECTED',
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
  }, [connectionStatusesQuery.data, projectDatasources])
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
  const reusableDatasources = useMemo(() => {
    const attachedIds = new Set(projectDatasources.map((datasource) => datasource.id))
    return (datasourceLibrary.data ?? []).filter((datasource) => !attachedIds.has(datasource.id))
  }, [datasourceLibrary.data, projectDatasources])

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
          {canManageConnections && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setReuseOpen(true)}
              className="h-7 gap-1 px-2 text-[10px]"
            >
              <Link2 size={12} />
              Dùng lại
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void Promise.all([datasourcesQuery.refetch(), connectionStatusesQuery.refetch()])}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới kết nối"
            aria-label="Làm mới kết nối"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <Dialog open={reuseOpen} onOpenChange={setReuseOpen}>
        <DialogContent className="max-h-[80dvh] max-w-lg overflow-y-auto rounded-md">
          <DialogHeader>
            <DialogTitle>Chọn kết nối dùng chung</DialogTitle>
            <DialogDescription>
              Gắn một kết nối đã cấu hình vào project này. Tags và cấu hình OPC UA được dùng chung, không cần import
              lại.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            {datasourceLibrary.isLoading ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Đang tải thư viện kết nối…</p>
            ) : reusableDatasources.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Không còn kết nối nào để thêm.</p>
            ) : (
              reusableDatasources.map((datasource) => {
                const configuredEndpoint =
                  datasource.config?.endpoint ?? datasource.config?.endpointUrl ?? datasource.config?.url
                return (
                  <div key={datasource.id} className="flex items-center gap-3 rounded-md border border-border p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{datasource.name}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {typeof configuredEndpoint === 'string' ? configuredEndpoint : datasource.type}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {datasource._count?.tags ?? 0} tags · {datasource._count?.projectLinks ?? 0} project đang dùng
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={attachDatasource.isPending}
                      onClick={() => {
                        void attachDatasource
                          .mutateAsync({ projectId, id: datasource.id })
                          .then(() => toast.success('Đã gắn kết nối dùng chung vào project'))
                          .catch((error: unknown) =>
                            toast.error(error instanceof Error ? error.message : 'Không thể gắn kết nối'),
                          )
                      }}
                    >
                      Thêm
                    </Button>
                  </div>
                )
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) setEditingDatasource(null)
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto max-w-md rounded-xl dark:border-slate-700/60 dark:bg-[#0b1321] dark:shadow-black/60">
          <form onSubmit={createConnection}>
            <DialogHeader className="dark:border-slate-700/50">
              <DialogTitle>
                {editingDatasource ? 'Sửa' : 'Thêm'} kết nối{' '}
                {DEFAULT_PROTOCOL_GROUPS.find((g) => g.protocol === selectedProtocol)?.name}
              </DialogTitle>
              <DialogDescription>
                {editingDatasource
                  ? 'Cập nhật tên hoặc đường dẫn kết nối.'
                  : 'Tạo datasource mới cho project hiện tại.'}
              </DialogDescription>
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
                  aria-invalid={duplicateEndpoint}
                  className="font-mono dark:border-slate-700/70 dark:bg-[#0f192a] dark:focus-visible:border-sky-500/70 dark:focus-visible:ring-sky-500/15"
                />
                {duplicateEndpoint ? (
                  <p className="text-xs text-destructive" role="alert">
                    Đường dẫn kết nối đã tồn tại trong project.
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
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCreateOpen(false)
                  setEditingDatasource(null)
                }}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={
                  createDatasource.isPending ||
                  updateDatasource.isPending ||
                  duplicateConnectionName ||
                  duplicateEndpoint
                }
              >
                {createDatasource.isPending || updateDatasource.isPending
                  ? 'Đang lưu...'
                  : editingDatasource
                    ? 'Lưu thay đổi'
                    : 'Tạo kết nối'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deletingDatasource)} onOpenChange={(open) => !open && setDeletingDatasource(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Bỏ kết nối khỏi project?</AlertDialogTitle>
            <AlertDialogDescription>
              Kết nối “{deletingDatasource?.name}” chỉ được tháo khỏi project này. Cấu hình và tags vẫn được giữ lại cho
              các project khác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteDatasource.isPending}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteDatasource.isPending}
              onClick={(event) => {
                event.preventDefault()
                void removeConnection()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteDatasource.isPending ? 'Đang xử lý...' : 'Bỏ khỏi project'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
                        const statusLabel =
                          item.status === 'CONNECTED'
                            ? 'Đã kết nối'
                            : item.status === 'DISCONNECTED'
                              ? 'Mất kết nối'
                              : 'Chưa xác định trạng thái'
                        const isLast = itemIndex === group.items.length - 1
                        const datasource = projectDatasources.find((candidate) => candidate.id === item.datasourceId)

                        return (
                          <div
                            key={item.id}
                            className={cn(
                              'group relative flex w-full items-start bg-transparent',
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
                              <span className="h-2 w-2 rounded-full border border-white bg-blue-500 shadow-2xs ring-1 ring-blue-400/40 dark:border-[#080e1a]" />
                            </span>

                            <Button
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
                              className="h-auto min-w-0 flex-1 items-start justify-start gap-2.5 rounded-none bg-transparent px-2 py-1.5 text-left shadow-none whitespace-normal hover:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent"
                            >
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

                              {!canManageConnections && (
                                <span
                                  className="relative mt-0.5 shrink-0"
                                  title={statusLabel}
                                  aria-label={`${item.name}: ${statusLabel}`}
                                >
                                  <ChevronRight
                                    size={16}
                                    className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-sky-400"
                                  />
                                  <span
                                    className={cn(
                                      'absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-white shadow-sm dark:border-[#080e1a]',
                                      item.status === 'CONNECTED' && 'bg-emerald-500',
                                      item.status === 'DISCONNECTED' && 'bg-rose-500',
                                      item.status === 'UNKNOWN' && 'bg-slate-300 dark:bg-slate-600',
                                    )}
                                  />
                                </span>
                              )}
                            </Button>
                            {canManageConnections && datasource && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="ghost"
                                    className="relative mt-1 mr-1 shrink-0 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
                                    title={`Tùy chọn ${item.name} · ${statusLabel}`}
                                    aria-label={`Tùy chọn ${item.name} · ${statusLabel}`}
                                  >
                                    <GripVertical size={14} />
                                    <span
                                      className={cn(
                                        'absolute right-0 top-0 h-2 w-2 rounded-full border border-white shadow-sm dark:border-[#080e1a]',
                                        item.status === 'CONNECTED' && 'bg-emerald-500',
                                        item.status === 'DISCONNECTED' && 'bg-rose-500',
                                        item.status === 'UNKNOWN' && 'bg-slate-300 dark:bg-slate-600',
                                      )}
                                    />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-36">
                                  <DropdownMenuItem onSelect={() => openEditConnection(datasource)}>
                                    <Pencil />
                                    Sửa kết nối
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onSelect={() => setDeletingDatasource(datasource)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 />
                                    Xóa kết nối
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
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
