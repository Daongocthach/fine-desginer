/**
 * Format raw byte counts to human-readable units (B, KB, MB, GB, TB).
 */
export function formatBytes(bytes?: number | null, decimals = 1): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes) || bytes < 0) {
    return '--'
  }
  if (bytes === 0) return '0 B'

  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  const unitIndex = Math.min(i, sizes.length - 1)
  const value = bytes / Math.pow(k, unitIndex)

  return `${value.toFixed(decimals)} ${sizes[unitIndex]}`
}

/**
 * Format seconds into a compact uptime string, e.g. "2d 5h", "4h 20m", "15m 30s".
 */
export function formatUptimeCompact(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || Number.isNaN(seconds) || seconds < 0) {
    return '--'
  }

  const sec = Math.floor(seconds)
  const days = Math.floor(sec / 86400)
  const hours = Math.floor((sec % 86400) / 3600)
  const minutes = Math.floor((sec % 3600) / 60)
  const remainingSec = sec % 60

  if (days > 0) {
    return `${days}d ${hours}h`
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  if (minutes > 0) {
    return `${minutes}m ${remainingSec}s`
  }
  return `${remainingSec}s`
}

export type ResourceUsageLevel = 'normal' | 'warning' | 'critical'

export function getUsageLevel(percent?: number | null): ResourceUsageLevel {
  if (percent === undefined || percent === null || Number.isNaN(percent)) return 'normal'
  if (percent >= 90) return 'critical'
  if (percent >= 75) return 'warning'
  return 'normal'
}

export function getUsageBadgeVariant(level: ResourceUsageLevel): 'active' | 'warning' | 'destructive' {
  switch (level) {
    case 'critical':
      return 'destructive'
    case 'warning':
      return 'warning'
    case 'normal':
    default:
      return 'active'
  }
}

export function getUsageProgressColor(level: ResourceUsageLevel): string {
  switch (level) {
    case 'critical':
      return 'bg-destructive'
    case 'warning':
      return 'bg-warning'
    case 'normal':
    default:
      return 'bg-primary'
  }
}
