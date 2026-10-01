import i18n from '@/i18n/config'
import { api, getErrorMessage } from '@/services/api'
import type {
  AiHealthCheckResult,
  AiHealthResponse,
  BackendHealthResponse,
  HealthCheckResult,
  RedisHealthCheckResult,
  RedisHealthResponse,
} from '../types'

const SERVER_SERVICE_NAME = 'fine-designer-server'

function elapsedSince(start: number) {
  return Math.round(performance.now() - start)
}

/** Checks the API server. Never rejects: a failure is returned as `ok: false`. */
export async function checkBackendHealth(signal?: AbortSignal): Promise<HealthCheckResult> {
  const start = performance.now()
  try {
    const data = await api.get<BackendHealthResponse>('/health', { signal })
    return {
      ok: data.status === 'ok',
      status: data.status || 'ok',
      service: data.service || SERVER_SERVICE_NAME,
      latencyMs: elapsedSince(start),
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    return {
      ok: false,
      status: 'error',
      service: SERVER_SERVICE_NAME,
      latencyMs: elapsedSince(start),
      checkedAt: new Date().toISOString(),
      error: getErrorMessage(error, i18n.t('systemHealth.errors.backend')),
    }
  }
}

/** Checks the 9Router AI gateway through the server. Never rejects. */
export async function checkAiHealth(signal?: AbortSignal): Promise<AiHealthCheckResult> {
  const start = performance.now()
  try {
    const data = await api.get<AiHealthResponse>('/health/ai', { signal })
    return {
      ok: Boolean(data.connected),
      connected: Boolean(data.connected),
      models: data.models || [],
      defaultModel: data.defaultModel || '',
      message: data.message || '',
      baseUrl: data.baseUrl,
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : elapsedSince(start),
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    const message = getErrorMessage(error, i18n.t('systemHealth.errors.ai'))
    return {
      ok: false,
      connected: false,
      models: [],
      defaultModel: '',
      message,
      latencyMs: elapsedSince(start),
      checkedAt: new Date().toISOString(),
      error: message,
    }
  }
}

/** Checks the shared Redis cache through the server. Never rejects. */
export async function checkRedisHealth(signal?: AbortSignal): Promise<RedisHealthCheckResult> {
  const start = performance.now()
  try {
    const data = await api.get<RedisHealthResponse>('/health/redis', { signal })
    return {
      connected: Boolean(data.connected),
      status: data.status ?? 'down',
      message: data.message || '',
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : elapsedSince(start),
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    const message = getErrorMessage(error, i18n.t('systemHealth.errors.redis'))
    return {
      connected: false,
      status: 'down',
      message,
      latencyMs: elapsedSince(start),
      checkedAt: new Date().toISOString(),
      error: message,
    }
  }
}
