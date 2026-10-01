export interface BackendHealthResponse {
  status: string
  service: string
}

export interface HealthCheckResult {
  ok: boolean
  status: string
  service: string
  latencyMs: number
  checkedAt: string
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

export type RedisStatus = 'up' | 'down' | 'disabled'

export interface RedisHealthResponse {
  connected: boolean
  status: RedisStatus
  message: string
  latencyMs: number
}

export interface RedisHealthCheckResult extends RedisHealthResponse {
  checkedAt: string
  error?: string
}
