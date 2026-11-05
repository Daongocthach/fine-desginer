import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Activity, ListChecks, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { StatusBadge, type StatusBadgeTone } from '@/common/components/ui/status-badge'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { ConnectionProtocol } from '@/features/datasources/constants'
import { useModbusTestResult } from '@/features/datasources/hooks'
import { useModbusStatusView } from '@/features/datasources/hooks/useModbusStatus'
import type { Datasource } from '@/features/datasources/types'
import type { ModbusStatusKind } from '@/features/datasources/utils/modbus.utils'
import { cn } from '@/utils/cn'
import { TreeGuide } from './TreeGuide'

export interface CommChildItem {
  id: string
  name: string
  status: 'CONNECTED' | 'DISCONNECTED' | 'UNKNOWN'
  endpoint?: string
  datasourceId?: string
  /** Modbus connections show their own explicit test status instead of the polled one. */
  isModbus?: boolean
  /** Number of this project's tags on the connection. */
  tagCount?: number
}

export interface CommunicationClientItemProps {
  item: CommChildItem
  protocol: ConnectionProtocol
  projectId: string
  datasource?: Datasource
  isLast: boolean
  canManage: boolean
  modbusTesting: boolean
  onOpen: () => void
  onTest: () => void
  onManageTags: () => void
  onEdit: () => void
  onDelete: () => void
}

/** One client of a protocol group: tree connector, name, endpoint and status dot. */
export function CommunicationClientItem({
  item,
  protocol,
  projectId,
  datasource,
  isLast,
  canManage,
  modbusTesting,
  onOpen,
  onTest,
  onManageTags,
  onEdit,
  onDelete,
}: CommunicationClientItemProps) {
  const { t } = useTranslation()
  const statusLabel = connectionStatusLabel(t, item.status)
  const tagCountLabel = t('designer.communicationTab.tagCount', { count: item.tagCount ?? 0 })
  const optionsLabel = t('designer.communicationTab.itemOptions', { name: item.name, status: statusLabel })
  const hasTagManager = Boolean(item.isModbus) || protocol === 'MQTT'

  return (
    <li className="group relative flex items-center pl-4">
      <TreeGuide isLast={isLast} />

      <div className="relative flex min-w-0 flex-1 items-center rounded-lg transition-colors hover:bg-accent/60">
        <Button
          type="button"
          variant="ghost"
          onClick={onOpen}
          className="h-auto min-w-0 flex-1 items-center justify-start gap-2 py-1.5 pr-1 pl-2 text-left font-normal whitespace-normal hover:bg-transparent"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-start justify-between gap-2">
              <SimpleTooltip content={`${item.name} · ${tagCountLabel}`}>
                <span className="min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere] text-xs font-medium text-foreground">
                  {item.name}
                </span>
              </SimpleTooltip>
              {item.isModbus && datasource ? (
                <ModbusStatusPill projectId={projectId} datasource={datasource} testing={modbusTesting} />
              ) : (
                <StatusPill tone={CONNECTION_TONE[item.status]} label={statusLabel} />
              )}
            </span>
            {item.endpoint && (
              <SimpleTooltip content={item.endpoint}>
                <span className="block whitespace-normal [overflow-wrap:anywhere] font-mono text-2xs leading-4 text-muted-foreground">
                  {item.endpoint}
                </span>
              </SimpleTooltip>
            )}
            <span className="sr-only">{tagCountLabel}</span>
          </span>
        </Button>

        {canManage && datasource && (
          <DropdownMenu>
            <SimpleTooltip content={optionsLabel}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className={cn(
                    'mr-1 size-6 shrink-0 text-muted-foreground transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100',
                    // With a pointer it floats over the dot on hover instead of reserving room for the name.
                    '[@media(hover:hover)]:absolute [@media(hover:hover)]:right-1 [@media(hover:hover)]:bg-background [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:shadow-xs',
                  )}
                  aria-label={optionsLabel}
                >
                  <MoreHorizontal size={14} />
                </Button>
              </DropdownMenuTrigger>
            </SimpleTooltip>
            <DropdownMenuContent align="end" className="w-44">
              {item.isModbus && (
                <DropdownMenuItem onSelect={onTest} disabled={modbusTesting}>
                  <Activity />
                  {t('modbus.sidebar.test')}
                </DropdownMenuItem>
              )}
              {hasTagManager && (
                <>
                  <DropdownMenuItem onSelect={onManageTags}>
                    <ListChecks />
                    {t('modbus.sidebar.manageTags')}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil />
                {t('designer.communicationTab.editConnection')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 />
                {t('designer.communicationTab.deleteConnection')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  )
}

/** `null` hides the dot: an unknown or never-tested status shows nothing. */
type StatusTone = StatusBadgeTone | null

const CONNECTION_TONE: Record<CommChildItem['status'], StatusTone> = {
  CONNECTED: 'ok',
  DISCONNECTED: 'bad',
  UNKNOWN: null,
}

const MODBUS_TONE: Record<ModbusStatusKind, StatusTone> = {
  untested: null,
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

/** Compact status badge with a tooltip. */
function StatusPill({ tone, label }: { tone: StatusTone; label: string }) {
  if (!tone) return null
  return (
    <SimpleTooltip content={label}>
      <StatusBadge tone={tone} label={label} className="max-w-[45%] shrink-0" />
    </SimpleTooltip>
  )
}

/** Status of a Modbus connection, from the last explicit test only. */
function ModbusStatusPill({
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
      <StatusPill tone={MODBUS_TONE[status.kind]} label={status.label} />
    </span>
  )
}
