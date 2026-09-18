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
}
