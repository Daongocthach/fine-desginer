import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  Activity,
  ChevronDown,
  ChevronRight,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { ConnectionDiagnosticsButton } from '@/features/datasources/components/ConnectionDiagnosticsDialog'
import { ConnectionFormDialog } from '@/features/datasources/components/ConnectionFormDialog'
import type { ConnectionProtocol } from '@/features/datasources/constants'
import { DeleteConnectionDialog } from '@/features/datasources/components/DeleteConnectionDialog'
import { ModbusConnectionDialog } from '@/features/datasources/components/modbus/ModbusConnectionDialog'
import { MqttManagerDialog } from '@/features/datasources/components/mqtt/MqttManagerDialog'
import {
  ModbusManagerDialog,
  type ModbusManagerTab,
} from '@/features/datasources/components/modbus/ModbusManagerDialog'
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
import {
  isModbusDatasource,
  modbusEndpointLabel,
  type ModbusStatusKind,
} from '@/features/datasources/utils/modbus.utils'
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
  items: CommChildItem[]
}

const DEFAULT_PROTOCOL_GROUPS: CommProtocolGroup[] = [
  { id: 'opc-ua', name: 'OPC UA', protocol: 'OPC_UA', items: [] },
  {
    id: 'modbus',
    name: 'Modbus',
    protocol: 'MODBUS_TCP',
    items: [],
  },
  { id: 'tcp-ip', name: 'TCP/IP', protocol: 'TCP_IP', items: [] },
  { id: 'mqtt', name: 'MQTT', protocol: 'MQTT', items: [] },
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
  const [mqttManagerId, setMqttManagerId] = useState<string | null>(null)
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

  // Viewers cannot add connections, so empty protocols are only noise for them.
  const visibleGroups = useMemo(
    () => (canManageConnections ? filteredGroups : filteredGroups.filter((group) => group.items.length > 0)),
    [canManageConnections, filteredGroups],
  )

  const totalClients = useMemo(() => {
    return protocolGroups.reduce((acc, g) => acc + g.items.length, 0)
  }, [protocolGroups])
  const activeDatasource = projectDatasources.find((datasource) => datasource.id === activeItem?.datasourceId) ?? null
  // POST /tags requires project EDIT permission (EDIT or ADMIN).
  const projectPermission = projectQuery.data?.accessPermission
  const canCreateTag = projectPermission === 'EDIT' || projectPermission === 'ADMIN'

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-sm font-semibold text-foreground">{t('designer.sidebar.communication')}</h2>
          <Badge variant="secondary" shape="pill" size="sm" className="px-2 py-0.5 text-muted-foreground tabular-nums">
            {totalClients}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {/* Placeholder: chưa gắn hành động */}
          <SimpleTooltip content={t('common.add')}>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label={t('common.add')}
            >
              <Plus size={14} />
            </Button>
          </SimpleTooltip>
          <ConnectionDiagnosticsButton projectId={projectId} />
          <SimpleTooltip content={t('designer.communicationTab.refresh')}>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={() => void Promise.all([datasourcesQuery.refetch(), connectionStatusesQuery.refetch()])}
              disabled={loading}
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label={t('designer.communicationTab.refresh')}
            >
              <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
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

      <MqttManagerDialog
        datasource={projectDatasources.find((candidate) => candidate.id === mqttManagerId) ?? null}
        projectId={projectId}
        canEdit={canManageConnections}
        onClose={() => setMqttManagerId(null)}
        onConfigure={(datasource) => {
          setMqttManagerId(null)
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

      {/* Search */}
      <div className="shrink-0 border-b border-border p-2.5">
        <div className="relative">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('designer.communicationTab.searchPlaceholder')}
            aria-label={t('designer.communicationTab.searchLabel')}
            startIcon={<Search size={13} />}
            className="h-8 pr-8 pl-8 text-xs"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label={t('common.clearSearch')}
              className="absolute top-1/2 right-1 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>

      {/* Connections grouped by protocol */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {datasourcesQuery.isError ? (
          <div className="py-8 text-center text-xs text-destructive" role="alert">
            {getErrorMessage(datasourcesQuery.error, t('designer.communicationTab.loadError'))}
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-muted-foreground">
            {search ? t('designer.communicationTab.noMatch', { search }) : t('designer.communicationTab.empty')}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleGroups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] ?? false
              const addLabel = t('designer.communicationTab.addConnection', { protocol: group.name })

              return (
                <Collapsible key={group.id} asChild open={!isCollapsed} onOpenChange={() => toggleGroup(group.id)}>
                  <Card className="p-1.5 select-none">
                    {/* Protocol header */}
                    <div className="flex h-8 items-center gap-1 rounded-lg pr-1 hover:bg-accent/50">
                      <CollapsibleTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-8 min-w-0 flex-1 justify-start gap-1.5 px-1.5 text-xs font-semibold text-foreground hover:bg-transparent"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{group.name}</span>
                        </Button>
                      </CollapsibleTrigger>
                      <span className="shrink-0 text-3xs font-medium text-muted-foreground tabular-nums">
                        {group.items.length}
                      </span>
                      {canManageConnections && (
                        <SimpleTooltip content={addLabel}>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => openCreateConnection(group.protocol)}
                            className="size-6 shrink-0 text-muted-foreground hover:text-primary"
                            aria-label={addLabel}
                          >
                            <Plus size={14} />
                          </Button>
                        </SimpleTooltip>
                      )}
                    </div>

                    <CollapsibleContent>
                      {group.items.length === 0 ? (
                        canManageConnections && (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => openCreateConnection(group.protocol)}
                            className="mt-0.5 ml-1.5 h-8 w-[calc(100%-0.375rem)] justify-start gap-1.5 border border-dashed border-border px-2.5 text-2xs font-normal text-muted-foreground hover:border-primary/40 hover:text-primary"
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                            {addLabel}
                          </Button>
                        )
                      ) : (
                        <ul className="mt-0.5 space-y-0.5">
                          {group.items.map((item) => {
                            const isSelected = selectedItemId === item.id
                            const statusLabel = connectionStatusLabel(t, item.status)
                            const datasource = projectDatasources.find(
                              (candidate) => candidate.id === item.datasourceId,
                            )
                            const tagCountLabel = t('designer.communicationTab.tagCount', { count: item.tagCount ?? 0 })

                            return (
                              <li
                                key={item.id}
                                className={cn(
                                  'group relative flex items-center rounded-lg transition-colors',
                                  isSelected ? 'bg-primary/10' : 'hover:bg-accent/60',
                                )}
                              >
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => {
                                    setSelectedItemId(item.id)
                                    if (item.isModbus && item.datasourceId) {
                                      openModbusManager(item.datasourceId)
                                      return
                                    }
                                    if (group.protocol === 'MQTT' && item.datasourceId) {
                                      setMqttManagerId(item.datasourceId)
                                      return
                                    }
                                    if (group.protocol !== 'OPC_UA') {
                                      toast.info(
                                        t('designer.communicationTab.browseUnsupported', { protocol: group.name }),
                                      )
                                      return
                                    }
                                    setActiveItem(item)
                                    setBrowserModalOpen(true)
                                  }}
                                  className="h-auto min-w-0 flex-1 items-center justify-start gap-2.5 py-1.5 pr-1 pl-2.5 text-left font-normal whitespace-normal hover:bg-transparent"
                                >
                                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <SimpleTooltip content={item.name}>
                                      <span
                                        className={cn(
                                          'truncate text-xs font-semibold',
                                          isSelected ? 'text-primary' : 'text-foreground',
                                        )}
                                      >
                                        {item.name}
                                      </span>
                                    </SimpleTooltip>
                                    <span className="flex min-w-0 items-center gap-1.5 text-2xs leading-4 text-muted-foreground">
                                      {item.isModbus && datasource ? (
                                        <ModbusItemStatus
                                          projectId={projectId}
                                          datasource={datasource}
                                          testing={
                                            modbusTest.isPending && modbusTest.variables?.datasourceId === datasource.id
                                          }
                                        />
                                      ) : (
                                        <StatusText tone={CONNECTION_TONE[item.status]} label={statusLabel} />
                                      )}
                                      {item.endpoint && (
                                        <>
                                          <span aria-hidden="true" className="shrink-0 opacity-50">
                                            ·
                                          </span>
                                          <SimpleTooltip content={item.endpoint}>
                                            <span className="min-w-0 truncate font-mono">{item.endpoint}</span>
                                          </SimpleTooltip>
                                        </>
                                      )}
                                    </span>
                                  </span>
                                  <SimpleTooltip content={tagCountLabel}>
                                    <Badge
                                      variant="secondary"
                                      size="sm"
                                      className="shrink-0 rounded-md py-0.5 text-muted-foreground tabular-nums"
                                    >
                                      <span aria-hidden="true">{item.tagCount ?? 0}</span>
                                      <span className="sr-only">{tagCountLabel}</span>
                                    </Badge>
                                  </SimpleTooltip>
                                </Button>
                                {canManageConnections && datasource && (
                                  <DropdownMenu>
                                    <SimpleTooltip
                                      content={t('designer.communicationTab.itemOptions', {
                                        name: item.name,
                                        status: statusLabel,
                                      })}
                                    >
                                      <DropdownMenuTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon-xs"
                                          variant="ghost"
                                          className="mr-1 size-6 shrink-0 text-muted-foreground transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0"
                                          aria-label={t('designer.communicationTab.itemOptions', {
                                            name: item.name,
                                            status: statusLabel,
                                          })}
                                        >
                                          <MoreHorizontal size={14} />
                                        </Button>
                                      </DropdownMenuTrigger>
                                    </SimpleTooltip>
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
                                          <DropdownMenuSeparator />
                                        </>
                                      )}
                                      {group.protocol === 'MQTT' && (
                                        <>
                                          <DropdownMenuItem onSelect={() => setMqttManagerId(datasource.id)}>
                                            <ListChecks />
                                            {t('modbus.sidebar.manageTags')}
                                          </DropdownMenuItem>
                                          <DropdownMenuSeparator />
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
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </CollapsibleContent>
                  </Card>
                </Collapsible>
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

type StatusTone = 'ok' | 'warn' | 'bad' | 'info' | 'muted'

const TONE_DOT: Record<StatusTone, string> = {
  ok: 'bg-success',
  warn: 'bg-warning',
  bad: 'bg-destructive',
  info: 'bg-primary animate-pulse',
  muted: 'bg-muted-foreground/40',
}

const TONE_TEXT: Record<StatusTone, string> = {
  ok: 'text-success',
  warn: 'text-warning',
  bad: 'text-destructive',
  info: 'text-primary',
  muted: 'text-muted-foreground',
}

const CONNECTION_TONE: Record<CommChildItem['status'], StatusTone> = {
  CONNECTED: 'ok',
  DISCONNECTED: 'bad',
  UNKNOWN: 'muted',
}

const MODBUS_TONE: Record<ModbusStatusKind, StatusTone> = {
  untested: 'muted',
  testing: 'info',
  stale: 'muted',
  readOk: 'ok',
  tcpOnly: 'warn',
  exception: 'warn',
  timeout: 'bad',
  refused: 'bad',
  config: 'bad',
  error: 'bad',
}

function connectionStatusLabel(t: TFunction, status: CommChildItem['status']) {
  if (status === 'CONNECTED') return t('designer.communicationTab.status.connected')
  if (status === 'DISCONNECTED') return t('designer.communicationTab.status.disconnected')
  return t('designer.communicationTab.status.unknown')
}

/** Status as a dot plus text, so it never relies on colour alone. */
function StatusText({ tone, label }: { tone: StatusTone; label: string }) {
  return (
    <span className={cn('inline-flex max-w-[60%] shrink-0 items-center gap-1.5', TONE_TEXT[tone])}>
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[tone])} />
      <span className="truncate">{label}</span>
    </span>
  )
}

/** Status of a Modbus connection, from the last explicit test only. */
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
    <span aria-live="polite" className="contents">
      <StatusText tone={MODBUS_TONE[status.kind]} label={status.label} />
    </span>
  )
}
