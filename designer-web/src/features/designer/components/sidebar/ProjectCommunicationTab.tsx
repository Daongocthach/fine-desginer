import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ChevronDown,
  ChevronRight,
  GripVertical,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { ConnectionFormDialog } from '@/features/datasources/components/ConnectionFormDialog'
import type { ConnectionProtocol } from '@/features/datasources/constants'
import { DeleteConnectionDialog } from '@/features/datasources/components/DeleteConnectionDialog'
import { ModbusConnectionDialog } from '@/features/datasources/components/modbus/ModbusConnectionDialog'
import {
  ModbusManagerDialog,
  type ModbusManagerTab,
} from '@/features/datasources/components/modbus/ModbusManagerDialog'
import { ModbusStatusBadge } from '@/features/datasources/components/modbus/ModbusStatusBadge'
import { OpcUaBrowserDialog } from '@/features/datasources/components/OpcUaBrowserDialog'
import {
  useCanManageConnections,
  useDatasourceConnectionStatuses,
  useModbusTest,
  useModbusTestResult,
  useProjectDatasources,
} from '@/features/datasources/hooks'
import { useModbusStatusView } from '@/features/datasources/hooks/useModbusStatus'
import type { Datasource } from '@/features/datasources/types'
import { isModbusDatasource, modbusEndpointLabel } from '@/features/datasources/utils/modbus.utils'
import { useDesignerStoreApi } from '@/features/designer/stores/designer.store'
import { useProject } from '@/features/projects/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'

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
  /** Modbus connections show their own explicit test status instead of the polled one. */
  isModbus?: boolean
  /** Number of this project's tags on the connection. */
  tagCount?: number
}

interface CommProtocolGroup {
  id: string
  name: string
  protocol: ConnectionProtocol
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

export function ProjectCommunicationTab({ projectId }: ProjectCommunicationTabProps) {
  const { t } = useTranslation()
  const datasourcesQuery = useProjectDatasources(projectId)
  const projectQuery = useProject(projectId)
  const projectDatasources = useMemo(() => datasourcesQuery.data ?? [], [datasourcesQuery.data])
  // Modbus connections are never polled: a test reads the PLC, so it only runs on request.
  const datasourceIds = useMemo(
    () => projectDatasources.filter((datasource) => !isModbusDatasource(datasource)).map((datasource) => datasource.id),
    [projectDatasources],
  )
  const connectionStatusesQuery = useDatasourceConnectionStatuses(projectId, datasourceIds)
  const loading = datasourcesQuery.isFetching || connectionStatusesQuery.isFetching
  const [search, setSearch] = useState('')
  const [formState, setFormState] = useState<{ protocol: ConnectionProtocol; datasource: Datasource | null } | null>(
    null,
  )
  const [modbusManager, setModbusManager] = useState<{ datasourceId: string; tab: ModbusManagerTab } | null>(null)
  const modbusTest = useModbusTest(projectId)
  const designerStore = useDesignerStoreApi()
  const [deletingDatasource, setDeletingDatasource] = useState<Datasource | null>(null)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [browserModalOpen, setBrowserModalOpen] = useState(false)
  const [activeItem, setActiveItem] = useState<CommChildItem | null>(null)
  const canManageConnections = useCanManageConnections(projectId)

  const openCreateConnection = (protocol: ConnectionProtocol) => setFormState({ protocol, datasource: null })
  const openModbusManager = (datasourceId: string, tab: ModbusManagerTab = 'tags') =>
    setModbusManager({ datasourceId, tab })
  /** Bindings to a deleted tag are dropped from the open screen too. */
  const dropTagBindings = (tagId: string) => {
    const { widgets, actions } = designerStore.getState()
    if (!widgets.some((widget) => widget.bindings?.some((binding) => binding.tagId === tagId))) return
    actions.replaceWidgets(
      widgets.map((widget) => ({ ...widget, bindings: widget.bindings?.filter((binding) => binding.tagId !== tagId) })),
    )
  }
  const openEditConnection = (datasource: Datasource) =>
    setFormState({ protocol: datasource.type.toUpperCase() as ConnectionProtocol, datasource })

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
        // MODBUS_TCP belongs to the Modbus group only.
        if (group.id === 'tcp-ip') return !type.includes('MODBUS') && (type.includes('TCP') || type.includes('SOCKET'))
        if (group.id === 'mqtt') return type.includes('MQTT')
        return false
      })

      const realItems: CommChildItem[] = matchedDatasources.map((ds) => {
        const cfg = ds.config as Record<string, unknown> | null | undefined
        const connectionStatus = connectionStatusesQuery.data?.[ds.id]
        const isModbus = isModbusDatasource(ds)
        const host =
          (cfg?.host as string | undefined) || (cfg?.endpoint as string | undefined) || (cfg?.url as string | undefined)
        const port = cfg?.port ? String(cfg.port) : ''
        const endpoint = isModbus
          ? modbusEndpointLabel(ds) || undefined
          : host
            ? port
              ? `${host}:${port}`
              : host
            : undefined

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
          isModbus,
          tagCount: ds._count?.tags ?? 0,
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
  // POST /tags requires project EDIT permission (EDIT or ADMIN).
  const projectPermission = projectQuery.data?.accessPermission
  const canCreateTag = projectPermission === 'EDIT' || projectPermission === 'ADMIN'

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#090f1b]">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-700/50 dark:bg-[#0d1524]">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
            {t('designer.sidebar.communication')}
          </h2>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {totalClients}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void Promise.all([datasourcesQuery.refetch(), connectionStatusesQuery.refetch()])}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title={t('designer.communicationTab.refresh')}
            aria-label={t('designer.communicationTab.refresh')}
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <ModbusConnectionDialog
        open={
          Boolean(formState) &&
          (formState?.protocol === 'MODBUS_TCP' ||
            Boolean(formState?.datasource && isModbusDatasource(formState.datasource)))
        }
        projectId={projectId}
        datasource={formState?.datasource}
        existing={projectDatasources}
        onClose={() => setFormState(null)}
        onManageTags={(created) => {
          setFormState(null)
          openModbusManager(created.id)
        }}
      />

      <ModbusManagerDialog
        datasource={projectDatasources.find((candidate) => candidate.id === modbusManager?.datasourceId) ?? null}
        projectId={projectId}
        canEdit={canManageConnections}
        initialTab={modbusManager?.tab}
        onClose={() => setModbusManager(null)}
        onConfigure={(datasource) => {
          setModbusManager(null)
          openEditConnection(datasource)
        }}
        onTagDeleted={dropTagBindings}
      />

      <ConnectionFormDialog
        open={Boolean(formState) && formState?.protocol !== 'MODBUS_TCP'}
        projectId={projectId}
        protocol={formState?.protocol}
        datasource={formState?.datasource}
        existing={projectDatasources}
        onClose={() => setFormState(null)}
      />

      <DeleteConnectionDialog
        projectId={projectId}
        datasource={deletingDatasource}
        onClose={() => setDeletingDatasource(null)}
        onDeleted={(deleted) => {
          if (modbusManager?.datasourceId === deleted.id) setModbusManager(null)
          if (activeItem?.datasourceId === deleted.id) {
            setBrowserModalOpen(false)
            setActiveItem(null)
          }
        }}
      />

      {/* Search Input */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-700/50 dark:bg-[#0b1220]">
        <div className="relative">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('designer.communicationTab.searchPlaceholder')}
            aria-label={t('designer.communicationTab.searchLabel')}
            startIcon={<Search size={13} />}
            className="h-8 pl-8 pr-8 text-xs"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label={t('common.clearSearch')}
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
            {getErrorMessage(datasourcesQuery.error, t('designer.communicationTab.loadError'))}
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            {search ? t('designer.communicationTab.noMatch', { search }) : t('designer.communicationTab.empty')}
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
                        title={t('designer.communicationTab.addConnection', { protocol: group.name })}
                        aria-label={t('designer.communicationTab.addConnection', { protocol: group.name })}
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
                            ? t('designer.communicationTab.status.connected')
                            : item.status === 'DISCONNECTED'
                              ? t('designer.communicationTab.status.disconnected')
                              : t('designer.communicationTab.status.unknown')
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
                                if (item.isModbus && item.datasourceId) {
                                  openModbusManager(item.datasourceId)
                                  return
                                }
                                if (group.protocol !== 'OPC_UA') {
                                  toast.info(t('designer.communicationTab.browseUnsupported', { protocol: group.name }))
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
                                <span className="mt-0.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  {t('designer.communicationTab.tagCount', { count: item.tagCount ?? 0 })}
                                </span>
                                {item.endpoint && (
                                  <span className="mt-0.5 block min-w-0 w-full whitespace-normal break-all font-mono text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                                    {item.endpoint}
                                  </span>
                                )}
                                {item.isModbus && datasource && (
                                  <ModbusItemStatus
                                    projectId={projectId}
                                    datasource={datasource}
                                    testing={
                                      modbusTest.isPending && modbusTest.variables?.datasourceId === datasource.id
                                    }
                                  />
                                )}
                              </span>

                              {!canManageConnections && !item.isModbus && (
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
                                    title={t('designer.communicationTab.itemOptions', {
                                      name: item.name,
                                      status: statusLabel,
                                    })}
                                    aria-label={t('designer.communicationTab.itemOptions', {
                                      name: item.name,
                                      status: statusLabel,
                                    })}
                                  >
                                    <GripVertical size={14} />
                                    <span
                                      className={cn(
                                        item.isModbus && 'hidden',
                                        'absolute right-0 top-0 h-2 w-2 rounded-full border border-white shadow-sm dark:border-[#080e1a]',
                                        item.status === 'CONNECTED' && 'bg-emerald-500',
                                        item.status === 'DISCONNECTED' && 'bg-rose-500',
                                        item.status === 'UNKNOWN' && 'bg-slate-300 dark:bg-slate-600',
                                      )}
                                    />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44">
                                  {item.isModbus && (
                                    <>
                                      <DropdownMenuItem
                                        onSelect={() => modbusTest.mutate({ datasourceId: datasource.id })}
                                        disabled={modbusTest.isPending}
                                      >
                                        <Activity />
                                        {t('modbus.sidebar.test')}
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onSelect={() => openModbusManager(datasource.id)}>
                                        <ListChecks />
                                        {t('modbus.sidebar.manageTags')}
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                  <DropdownMenuItem onSelect={() => openEditConnection(datasource)}>
                                    <Pencil />
                                    {t('designer.communicationTab.editConnection')}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onSelect={() => setDeletingDatasource(datasource)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 />
                                    {t('designer.communicationTab.deleteConnection')}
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

/** Status line of a Modbus connection: icon + text, from the last explicit test only. */
function ModbusItemStatus({
  projectId,
  datasource,
  testing,
}: {
  projectId: string
  datasource: Datasource
  testing: boolean
}) {
  const stored = useModbusTestResult(projectId, datasource.id)
  const status = useModbusStatusView(datasource, stored.data, testing)
  return (
    <span className="mt-1 block" aria-live="polite">
      <ModbusStatusBadge kind={status.kind} label={status.label} size="sm" />
    </span>
  )
}
