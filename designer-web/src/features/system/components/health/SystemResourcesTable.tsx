import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Progress } from '@/common/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { SystemResourceInfo } from '../../types'
import { formatBytes, formatUptimeCompact, getUsageLevel, getUsageProgressColor } from '../../utils'

const HEAD_CLASS = 'h-auto px-5 py-3 text-xs font-bold tracking-normal whitespace-nowrap'
const CELL_CLASS = 'px-5 py-4 text-sm text-foreground/80'
/** Compact variant (settings page): small uppercase headings, no details column. */
const COMPACT_HEAD_CLASS =
  'h-auto px-5 py-2.5 text-2xs font-semibold uppercase tracking-wider whitespace-nowrap text-muted-foreground'
const COMPACT_CELL_CLASS = 'h-13 px-5 py-3 text-pj-body text-muted-foreground'

interface ResourceRow {
  key: string
  name: string
  /** Percent used; omitted for rows without a meaningful usage bar. */
  percent?: number
  value: ReactNode
  details: ReactNode
  detailsTitle?: string
}

function UsageCell({ percent, compact = false }: { percent?: number; compact?: boolean }) {
  if (percent === undefined) return <span className="text-muted-foreground">--</span>
  return (
    <div className={cn('flex items-center gap-3', compact ? 'min-w-32' : 'min-w-40')}>
      <Progress
        value={percent}
        indicatorClassName={getUsageProgressColor(getUsageLevel(percent))}
        className={cn('h-1.5 flex-1', compact && 'max-w-36')}
      />
      <span className="w-12 text-right text-xs font-semibold tabular-nums text-foreground">{percent.toFixed(1)}%</span>
    </div>
  )
}

/** Server RAM, process memory, disk and OS/uptime as table rows. `compact` drops the details column. */
export function SystemResourcesTable({ system, compact = false }: { system?: SystemResourceInfo; compact?: boolean }) {
  const { t } = useTranslation()
  if (!system) return null

  const { memory, storage, cpu, uptime, platform } = system
  const heapPercent =
    memory.processHeapTotalBytes > 0
      ? Math.round((memory.processHeapUsedBytes / memory.processHeapTotalBytes) * 1000) / 10
      : 0
  const usedOfTotal = (used: number, total: number) => (
    <span className="tabular-nums">
      <span className="font-semibold text-foreground">{formatBytes(used)}</span> / {formatBytes(total)}
    </span>
  )

  const rows: ResourceRow[] = [
    {
      key: 'ram',
      name: t('systemHealth.resources.systemRam'),
      percent: memory.systemUsagePercent,
      value: usedOfTotal(memory.systemUsedBytes, memory.systemTotalBytes),
      details: `${t('systemHealth.resources.free')}: ${formatBytes(memory.systemFreeBytes)}`,
    },
    {
      key: 'heap',
      name: t('systemHealth.resources.processMemory'),
      percent: heapPercent,
      value: usedOfTotal(memory.processHeapUsedBytes, memory.processHeapTotalBytes),
      details: t('systemHealth.resources.rss', { rss: formatBytes(memory.processRssBytes) }),
    },
    {
      key: 'storage',
      name: t('systemHealth.resources.storage'),
      percent: storage?.usagePercent,
      value: storage
        ? usedOfTotal(storage.usedBytes, storage.totalBytes)
        : t('systemHealth.resources.storageUnavailable'),
      details: storage ? `${t('systemHealth.resources.available')}: ${formatBytes(storage.freeBytes)}` : '--',
    },
    {
      key: 'os',
      name: t('systemHealth.resources.osAndUptime'),
      value: (
        <span className={cn('font-mono text-xs', compact && 'rounded bg-muted px-2 py-0.5')}>
          {platform.os} {platform.arch} · {platform.nodeVersion}
        </span>
      ),
      details: `${t('systemHealth.resources.uptimeValue', { uptime: formatUptimeCompact(uptime.processSeconds) })} · ${t('systemHealth.resources.systemUptime', { uptime: formatUptimeCompact(uptime.systemSeconds) })}`,
      detailsTitle: t('systemHealth.resources.cores', { count: cpu.cores, model: cpu.model }),
    },
  ]

  const headClass = compact ? COMPACT_HEAD_CLASS : HEAD_CLASS
  const cellClass = compact ? COMPACT_CELL_CLASS : CELL_CLASS
  return (
    <Table
      className={cn('text-left', compact ? 'min-w-[560px]' : 'min-w-[760px]')}
      wrapperClassName={cn('flex-none h-auto scrollbar-visible', compact && 'rounded-none border-0')}
    >
      <TableHeader className="bg-muted">
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(headClass, compact && 'w-[36%]')}>
            {t('systemHealth.resources.columns.resource')}
          </TableHead>
          <TableHead className={cn(headClass, compact && 'w-[36%]')}>
            {t('systemHealth.resources.columns.usage')}
          </TableHead>
          <TableHead className={headClass}>{t('systemHealth.resources.columns.value')}</TableHead>
          {!compact && <TableHead className={headClass}>{t('systemHealth.resources.columns.details')}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key} className="hover:bg-accent/50">
            <TableCell
              className={cn(cellClass, compact ? 'font-medium' : 'font-semibold', 'text-foreground whitespace-nowrap')}
            >
              {row.name}
            </TableCell>
            <TableCell className={cellClass}>
              <UsageCell percent={row.percent} compact={compact} />
            </TableCell>
            <TableCell className={cn(cellClass, 'whitespace-nowrap')}>
              <SimpleTooltip content={compact ? row.detailsTitle : undefined}>
                <span>{row.value}</span>
              </SimpleTooltip>
            </TableCell>
            {!compact && (
              <TableCell className={cn(cellClass, 'text-xs')}>
                <SimpleTooltip content={row.detailsTitle}>
                  <span>{row.details}</span>
                </SimpleTooltip>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
