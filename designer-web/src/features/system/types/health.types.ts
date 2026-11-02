export interface SystemMemoryInfo {
  systemTotalBytes: number
  systemFreeBytes: number
  systemUsedBytes: number
  systemUsagePercent: number
  processRssBytes: number
  processHeapUsedBytes: number
  processHeapTotalBytes: number
}

export interface SystemStorageInfo {
  totalBytes: number
  freeBytes: number
  usedBytes: number
  usagePercent: number
}

export interface SystemCpuInfo {
  cores: number
  model: string
  loadAvg: number[]
}

export interface SystemUptimeInfo {
  processSeconds: number
  systemSeconds: number
}

export interface SystemPlatformInfo {
  os: string
  arch: string
  nodeVersion: string
}

export interface SystemResourceInfo {
  memory: SystemMemoryInfo
  storage?: SystemStorageInfo
  cpu: SystemCpuInfo
  uptime: SystemUptimeInfo
  platform: SystemPlatformInfo
}

export interface DatabaseHealthInfo {
  status: 'up' | 'down'
  latencyMs?: number
}

export interface BackendHealthResponse {
  status: string
  service: string
  timestamp?: string
  database?: DatabaseHealthInfo
  system?: SystemResourceInfo
}

export interface HealthCheckResult {
  ok: boolean
  status: string
  service: string
  latencyMs: number
  checkedAt: string
  database?: DatabaseHealthInfo
  system?: SystemResourceInfo
  error?: string
}

export interface AiModel {
  id: string
  vision: boolean
}

export interface AiHealthResponse {
  connected: boolean
  models: AiModel[]
  defaultModel: string
  message: string
  baseUrl?: string
  latencyMs?: number
}

export interface AiHealthCheckResult {
  ok: boolean
  connected: boolean
  models: AiModel[]
  defaultModel: string
  message: string
  baseUrl?: string
  latencyMs: number
  checkedAt: string
  error?: string
}
