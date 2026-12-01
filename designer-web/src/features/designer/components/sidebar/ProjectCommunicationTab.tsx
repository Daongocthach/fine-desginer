import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, RefreshCw, Search, X } from 'lucide-react'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { AddConnectionMenu } from './AddConnectionMenu'
import { GroupChevron, GroupCount, GroupName } from './SidebarGroupLabel'
import { CommunicationClientItem, type CommChildItem } from './CommunicationClientItem'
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
  useProjectDatasources,
} from '@/features/datasources/hooks'
import type { Datasource } from '@/features/datasources/types'
import { isModbusDatasource, modbusEndpointLabel } from '@/features/datasources/utils/modbus.utils'
import { useDesignerStoreApi } from '@/features/designer/stores/designer.store'
import { useProject } from '@/features/projects/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'

export interface ProjectCommunicationTabProps {
  projectId: string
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

  /** Modbus/MQTT open their tag manager, OPC UA its browser; other protocols cannot be browsed yet. */
  const openItem = (item: CommChildItem, group: CommProtocolGroup) => {
    if (item.isModbus && item.datasourceId) return openModbusManager(item.datasourceId)
    if (group.protocol === 'MQTT' && item.datasourceId) return setMqttManagerId(item.datasourceId)
    if (group.protocol !== 'OPC_UA') {
      toast.info(t('designer.communicationTab.browseUnsupported', { protocol: group.name }))
      return
    }
    setActiveItem(item)
    setBrowserModalOpen(true)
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

  // Only protocols with connections are listed; new ones are added from the header "+".
  const visibleGroups = useMemo(() => filteredGroups.filter((group) => group.items.length > 0), [filteredGroups])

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
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('designer.sidebar.communication')}</SidebarPanelTitle>
          <CountBadge value={totalClients} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canManageConnections && <AddConnectionMenu onSelect={openCreateConnection} />}
          <SimpleTooltip content={t('designer.communicationTab.refresh')}>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => void Promise.all([datasourcesQuery.refetch(), connectionStatusesQuery.refetch()])}
              disabled={loading}
              className="text-muted-foreground hover:text-foreground"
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
      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <div className="relative">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('designer.communicationTab.searchPlaceholder')}
            aria-label={t('designer.communicationTab.searchLabel')}
            startIcon={<Search size={14} className="text-muted-foreground" />}
            className="pr-8"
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
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {datasourcesQuery.isError ? (
          <div className="py-8 text-center text-xs text-destructive" role="alert">
            {getErrorMessage(datasourcesQuery.error, t('designer.communicationTab.loadError'))}
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-muted-foreground">
            {search
              ? t('designer.communicationTab.noMatch', { search })
              : t(canManageConnections ? 'designer.communicationTab.emptyCanAdd' : 'designer.communicationTab.empty')}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleGroups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] ?? false
              const addLabel = t('designer.communicationTab.addConnection', { protocol: group.name })

              return (
                <Collapsible key={group.id} asChild open={!isCollapsed} onOpenChange={() => toggleGroup(group.id)}>
                  <section className="select-none">
                    {/* Protocol header */}
                    <div className="group/header relative flex h-8 items-center gap-1 pr-2">
                      <CollapsibleTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-8 min-w-0 flex-1 justify-start gap-1 px-2 hover:bg-transparent"
                        >
                          <GroupName>{group.name}</GroupName>
                          <GroupChevron collapsed={isCollapsed} />
                        </Button>
                      </CollapsibleTrigger>
                      <GroupCount
                        className={cn(
                          canManageConnections &&
                            'transition-opacity [@media(hover:hover)]:group-hover/header:opacity-0 group-focus-within/header:opacity-0',
                        )}
                        value={group.items.length}
                      />
                      {canManageConnections && (
                        <SimpleTooltip content={addLabel}>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => openCreateConnection(group.protocol)}
                            className="size-6 shrink-0 text-muted-foreground transition-opacity group-hover/header:opacity-100 hover:text-primary focus-visible:opacity-100 [@media(hover:hover)]:absolute [@media(hover:hover)]:top-1/2 [@media(hover:hover)]:right-0.5 [@media(hover:hover)]:-translate-y-1/2 [@media(hover:hover)]:opacity-0"
                            aria-label={addLabel}
                          >
                            <Plus size={14} />
                          </Button>
                        </SimpleTooltip>
                      )}
                    </div>

                    <CollapsibleContent>
                      {/* The tree rail sits under the chevron centre. */}
                      <ul className="mt-0.5 space-y-1">
                        {group.items.map((item) => {
                          const datasource = projectDatasources.find((candidate) => candidate.id === item.datasourceId)
                          return (
                            <CommunicationClientItem
                              key={item.id}
                              item={item}
                              protocol={group.protocol}
                              projectId={projectId}
                              datasource={datasource}
                              canManage={canManageConnections}
                              modbusTesting={
                                modbusTest.isPending && modbusTest.variables?.datasourceId === item.datasourceId
                              }
                              onOpen={() => openItem(item, group)}
                              onTest={() => datasource && modbusTest.mutate({ datasourceId: datasource.id })}
                              onManageTags={() => {
                                if (!datasource) return
                                if (item.isModbus) openModbusManager(datasource.id)
                                else setMqttManagerId(datasource.id)
                              }}
                              onEdit={() => datasource && openEditConnection(datasource)}
                              onDelete={() => datasource && setDeletingDatasource(datasource)}
                            />
                          )
                        })}
                      </ul>
                    </CollapsibleContent>
                  </section>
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
