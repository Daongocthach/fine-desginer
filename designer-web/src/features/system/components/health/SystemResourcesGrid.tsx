import { Cpu, HardDrive, Layers, Server } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Card } from '@/common/components/ui/card'
import { Progress } from '@/common/components/ui/progress'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { SystemResourceInfo } from '../../types'
import {
  formatBytes,
  formatUptimeCompact,
  getUsageBadgeVariant,
  getUsageLevel,
  getUsageProgressColor,
} from '../../utils'

export interface SystemResourcesGridProps {
  system?: SystemResourceInfo
}

export function SystemResourcesGrid({ system }: SystemResourcesGridProps) {
  const { t } = useTranslation()

  if (!system) return null

  const { memory, storage, cpu, uptime, platform } = system

  const ramLevel = getUsageLevel(memory.systemUsagePercent)
  const ramBadgeVariant = getUsageBadgeVariant(ramLevel)
  const ramProgressColor = getUsageProgressColor(ramLevel)

  const heapPercent =
    memory.processHeapTotalBytes > 0
      ? Math.round((memory.processHeapUsedBytes / memory.processHeapTotalBytes) * 1000) / 10
      : 0
  const heapLevel = getUsageLevel(heapPercent)
  const heapBadgeVariant = getUsageBadgeVariant(heapLevel)
  const heapProgressColor = getUsageProgressColor(heapLevel)

  const storagePercent = storage?.usagePercent ?? 0
  const storageLevel = getUsageLevel(storagePercent)
  const storageBadgeVariant = getUsageBadgeVariant(storageLevel)
  const storageProgressColor = getUsageProgressColor(storageLevel)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. System RAM Card */}
      <Card className="p-4 flex flex-col justify-between gap-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              <Cpu size={16} aria-hidden="true" />
            </div>
            <span>{t('systemHealth.resources.systemRam')}</span>
          </div>
          <Badge variant={ramBadgeVariant} shape="pill" size="sm">
            {memory.systemUsagePercent.toFixed(1)}%
          </Badge>
        </div>

        <div>
          <div className="text-xl font-bold tabular-nums text-foreground">
            {formatBytes(memory.systemUsedBytes)}
            <span className="text-xs font-normal text-muted-foreground ml-1.5">
              / {formatBytes(memory.systemTotalBytes)}
            </span>
          </div>
          <Progress value={memory.systemUsagePercent} indicatorClassName={ramProgressColor} className="h-1.5 mt-2" />
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/50">
          <span>{t('systemHealth.resources.free')}</span>
          <span className="font-medium text-foreground tabular-nums">{formatBytes(memory.systemFreeBytes)}</span>
        </div>
      </Card>

      {/* 2. Process Memory (Node.js) Card */}
      <Card className="p-4 flex flex-col justify-between gap-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <div className="p-1.5 rounded-md bg-info/10 text-info">
              <Layers size={16} aria-hidden="true" />
            </div>
            <span>{t('systemHealth.resources.processMemory')}</span>
          </div>
          <SimpleTooltip content={t('systemHealth.resources.rss', { rss: formatBytes(memory.processRssBytes) })}>
            <Badge variant={heapBadgeVariant} shape="pill" size="sm">
              RSS {formatBytes(memory.processRssBytes)}
            </Badge>
          </SimpleTooltip>
        </div>

        <div>
          <div className="text-xl font-bold tabular-nums text-foreground">
            {formatBytes(memory.processHeapUsedBytes)}
            <span className="text-xs font-normal text-muted-foreground ml-1.5">
              / {formatBytes(memory.processHeapTotalBytes)}
            </span>
          </div>
          <Progress value={heapPercent} indicatorClassName={heapProgressColor} className="h-1.5 mt-2" />
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/50">
          <span>Heap V8</span>
          <span className="font-medium text-foreground tabular-nums">{heapPercent.toFixed(1)}%</span>
        </div>
      </Card>

      {/* 3. Storage / Disk Card */}
      <Card className="p-4 flex flex-col justify-between gap-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <div className="p-1.5 rounded-md bg-warning/10 text-warning">
              <HardDrive size={16} aria-hidden="true" />
            </div>
            <span>{t('systemHealth.resources.storage')}</span>
          </div>
          {storage ? (
            <Badge variant={storageBadgeVariant} shape="pill" size="sm">
              {storagePercent.toFixed(1)}%
            </Badge>
          ) : (
            <Badge variant="offline" shape="pill" size="sm">
              --
            </Badge>
          )}
        </div>

        <div>
          {storage ? (
            <>
              <div className="text-xl font-bold tabular-nums text-foreground">
                {formatBytes(storage.usedBytes)}
                <span className="text-xs font-normal text-muted-foreground ml-1.5">
                  / {formatBytes(storage.totalBytes)}
                </span>
              </div>
              <Progress value={storagePercent} indicatorClassName={storageProgressColor} className="h-1.5 mt-2" />
            </>
          ) : (
            <div className="text-sm text-muted-foreground italic py-1">
              {t('systemHealth.resources.storageUnavailable')}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/50">
          <span>{t('systemHealth.resources.available')}</span>
          <span className="font-medium text-foreground tabular-nums">
            {storage ? formatBytes(storage.freeBytes) : '--'}
          </span>
        </div>
      </Card>

      {/* 4. OS & Uptime Card */}
      <Card className="p-4 flex flex-col justify-between gap-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <div className="p-1.5 rounded-md bg-secondary text-secondary-foreground">
              <Server size={16} aria-hidden="true" />
            </div>
            <span>{t('systemHealth.resources.osAndUptime')}</span>
          </div>
          <Badge variant="outline" shape="pill" size="sm" className="font-mono text-3xs">
            {platform.os} {platform.arch}
          </Badge>
        </div>

        <div>
          <div className="text-xl font-bold tabular-nums text-foreground">
            {formatUptimeCompact(uptime.processSeconds)}
            <span className="text-xs font-normal text-muted-foreground ml-1.5">uptime</span>
          </div>
          <SimpleTooltip
            content={t('systemHealth.resources.cores', {
              count: cpu.cores,
              model: cpu.model,
            })}
          >
            <p className="text-xs text-muted-foreground truncate mt-2">
              {cpu.cores} {t('systemHealth.resources.cores', { count: cpu.cores, model: '' }).trim()} • {cpu.model}
            </p>
          </SimpleTooltip>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/50">
          <span>{platform.nodeVersion}</span>
          <span className="font-medium text-foreground tabular-nums">
            {t('systemHealth.resources.systemUptime', {
              uptime: formatUptimeCompact(uptime.systemSeconds),
            })}
          </span>
        </div>
      </Card>
    </div>
  )
}
