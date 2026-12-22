import { api } from '@/services/api'

export type ErrorLogLevel = 'error' | 'warn'

export interface SystemErrorLogEntry {
  id: string
  timestamp: string
  level: ErrorLogLevel
  context: string
  message: string
  stack?: string
}

export interface SystemErrorLogsResponse {
  items: SystemErrorLogEntry[]
  total: number
}

export const errorLogsService = {
  list(params?: { level?: 'all' | ErrorLogLevel; search?: string; limit?: number }): Promise<SystemErrorLogsResponse> {
    const query = new URLSearchParams()
    if (params?.level && params.level !== 'all') query.set('level', params.level)
    if (params?.search?.trim()) query.set('search', params.search.trim())
    if (params?.limit) query.set('limit', String(params.limit))
    const qs = query.toString()
    return api.get<SystemErrorLogsResponse>(`/system/error-logs${qs ? `?${qs}` : ''}`)
  },

  clear(): Promise<{ cleared: number }> {
    return api.delete<{ cleared: number }>('/system/error-logs')
  },
}
