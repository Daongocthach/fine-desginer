export type SubsystemHealthStatus = 'operational' | 'degraded' | 'down' | 'maintenance'

export interface SubsystemInfo {
  id: string
  name: string
  category: 'api' | 'database' | 'protocol' | 'service'
  status: SubsystemHealthStatus
  latencyMs: number
  endpoint?: string
  description: string
  details: Record<string, string | number | boolean>
  lastSync: string
}

export interface SystemResourceMetrics {
  cpuUsagePercent: number
  memoryUsedMb: number
  memoryTotalMb: number
  diskUsedGb: number
  diskTotalGb: number
  uptimeSeconds: number
  networkInboundMbPerSec: number
  networkOutboundMbPerSec: number
  activeWebsockets: number
  totalTagsPolled: number
}

export interface HealthCheckEvent {
  id: string
  timestamp: string
  component: string
  status: 'ok' | 'warning' | 'error'
  message: string
  responseTimeMs: number
}
