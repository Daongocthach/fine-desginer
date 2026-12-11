import { api } from '@/services/api'
import type { SystemUpdateReport } from '../types'

/** Checks internal update manifest through backend `/api/system/update`. */
export function fetchSystemUpdate(signal?: AbortSignal): Promise<SystemUpdateReport> {
  return api.get<SystemUpdateReport>('/system/update', { signal })
}
