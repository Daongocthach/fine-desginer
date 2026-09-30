import { httpClient } from './http-client'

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

export interface AiHealthResponse {
  connected: boolean
  models: Array<{ id: string; vision: boolean }>
  defaultModel: string
  message: string
  baseUrl?: string
  latencyMs?: number
}

export interface AiHealthCheckResult {
  ok: boolean
  connected: boolean
  models: Array<{ id: string; vision: boolean }>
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

export const healthApi = {
  async check(): Promise<HealthCheckResult> {
    const start = performance.now()
    try {
      const data = await httpClient<BackendHealthResponse>('/health')
      const latencyMs = Math.round(performance.now() - start)
      return {
        ok: data.status === 'ok',
        status: data.status || 'ok',
        service: data.service || 'fine-designer-server',
        latencyMs,
        checkedAt: new Date().toISOString(),
      }
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start)
      const message = err instanceof Error ? err.message : 'Không thể kết nối đến máy chủ'
      return {
        ok: false,
        status: 'error',
        service: 'fine-designer-server',
        latencyMs,
        checkedAt: new Date().toISOString(),
        error: message,
      }
    }
  },

  async checkAi(): Promise<AiHealthCheckResult> {
    const start = performance.now()
    try {
      const data = await httpClient<AiHealthResponse>('/health/ai')
      const latencyMs = typeof data.latencyMs === 'number' ? data.latencyMs : Math.round(performance.now() - start)
      return {
        ok: Boolean(data.connected),
        connected: Boolean(data.connected),
        models: data.models || [],
        defaultModel: data.defaultModel || '',
        message: data.message || '',
        baseUrl: data.baseUrl,
        latencyMs,
        checkedAt: new Date().toISOString(),
      }
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start)
      const message = err instanceof Error ? err.message : 'Không thể kết nối đến 9Router AI Gateway'
      return {
        ok: false,
        connected: false,
        models: [],
        defaultModel: '',
        message,
        latencyMs,
        checkedAt: new Date().toISOString(),
        error: message,
      }
    }
  },

  async checkRedis(): Promise<RedisHealthCheckResult> {
    const start = performance.now()
    try {
      const data = await httpClient<RedisHealthResponse>('/health/redis')
      return {
        connected: Boolean(data.connected),
        status: data.status ?? 'down',
        message: data.message || '',
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : Math.round(performance.now() - start),
        checkedAt: new Date().toISOString(),
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể kiểm tra Redis'
      return {
        connected: false,
        status: 'down',
        message,
        latencyMs: Math.round(performance.now() - start),
        checkedAt: new Date().toISOString(),
        error: message,
      }
    }
  },
}
