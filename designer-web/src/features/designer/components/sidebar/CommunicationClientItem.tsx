import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Activity, Cable, ListChecks, MoreHorizontal, Network, Pencil, Radio, Router, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { StatusBadgeTone } from '@/common/components/ui/status-badge'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { ConnectionProtocol } from '@/features/datasources/constants'
import { useModbusTestResult } from '@/features/datasources/hooks'
import { useModbusStatusView } from '@/features/datasources/hooks/useModbusStatus'
import type { Datasource } from '@/features/datasources/types'
import type { ModbusStatusKind } from '@/features/datasources/utils/modbus.utils'
import { cn } from '@/utils/cn'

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
  canManage: boolean
  modbusTesting: boolean
  onOpen: () => void
  onTest: () => void
  onManageTags: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Avatar icon of each protocol. */
const PROTOCOL_ICON = { OPC_UA: Network, MODBUS_TCP: Cable, TCP_IP: Router, MQTT: Radio } as const

/**
 * One client of a protocol group, laid out like a Zalo conversation: a round
 * protocol avatar with the status dot on its edge, the name in bold with the
 * tag count on the right, and the endpoint below.
 */
export function CommunicationClientItem({
  item,
  protocol,
  projectId,
  datasource,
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
  const ProtocolIcon = PROTOCOL_ICON[protocol] ?? Network
  const tagCountLabel = t('designer.communicationTab.tagCount', { count: item.tagCount ?? 0 })
  const optionsLabel = t('designer.communicationTab.itemOptions', { name: item.name, status: statusLabel })
  const hasTagManager = Boolean(item.isModbus) || protocol === 'MQTT'

  return (
    <li className="group/row relative">
      <div
        className={cn('relative flex min-w-0 items-center', sidebarRowClass(false))}
      >
        <Button
          type="button"
          variant="ghost"
          onClick={onOpen}
          className="h-auto min-w-0 flex-1 items-center justify-start gap-2.5 py-2 pr-2 pl-2.5 text-left font-normal whitespace-normal hover:bg-transparent"
        >
          <SidebarRowAvatar
            badge={
              item.isModbus && datasource ? (
                <ModbusStatusDot projectId={projectId} datasource={datasource} testing={modbusTesting} />
              ) : (
                <StatusDot tone={CONNECTION_TONE[item.status]} label={statusLabel} />
              )
            }
          >
            <ProtocolIcon aria-hidden="true" />
          </SidebarRowAvatar>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <SimpleTooltip content={`${item.name} · ${tagCountLabel}`}>
              <span className="min-w-0 truncate text-sm font-medium text-foreground">{item.name}</span>
            </SimpleTooltip>
            {item.endpoint && (
              <SimpleTooltip content={item.endpoint}>
                <span className="block truncate font-mono text-2xs leading-4 text-muted-foreground">
                  {item.endpoint}
                </span>
              </SimpleTooltip>
            )}
          </span>
          <span
            aria-hidden="true"
            className="shrink-0 font-mono text-2xs text-muted-foreground/80 tabular-nums transition-opacity [@media(hover:hover)]:group-hover/row:opacity-0"
          >
            {(item.tagCount ?? 0).toLocaleString()}
          </span>
          <span className="sr-only">{tagCountLabel}</span>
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
                    'mr-1 size-6 shrink-0 text-muted-foreground transition-opacity group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100',
                    // With a pointer it floats over the tag count on hover instead of reserving room for the name.
                    '[@media(hover:hover)]:absolute [@media(hover:hover)]:right-1 [@media(hover:hover)]:opacity-0',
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

const DOT_COLOR: Record<StatusBadgeTone, string> = {
  ok: 'bg-success ring-success/20',
  warn: 'bg-warning ring-warning/20',
  bad: 'bg-destructive ring-destructive/20',
  info: 'bg-info ring-info/25 motion-safe:animate-pulse',
  paused: 'bg-info ring-info/20',
  muted: 'bg-muted-foreground/50 ring-muted-foreground/15',
}

/** Status as a glowing dot; the label is in the tooltip and for screen readers. No status shows a hollow dot. */
function StatusDot({ tone, label }: { tone: StatusTone; label: string }) {
  if (!tone) {
    return <span aria-hidden="true" className="size-2 shrink-0 rounded-full border border-muted-foreground/40" />
  }
  return (
    <SimpleTooltip content={label}>
      <span className="relative flex size-2 shrink-0">
        {tone === 'ok' && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-success/60 motion-safe:animate-ping motion-safe:[animation-duration:2.4s]"
          />
        )}
        <span aria-hidden="true" className={cn('relative size-2 rounded-full ring-3', DOT_COLOR[tone])} />
        <span className="sr-only">{label}</span>
      </span>
    </SimpleTooltip>
  )
}

/** Status of a Modbus connection, from the last explicit test only. */
function ModbusStatusDot({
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
      <StatusDot tone={MODBUS_TONE[status.kind]} label={status.label} />
    </span>
  )
}
