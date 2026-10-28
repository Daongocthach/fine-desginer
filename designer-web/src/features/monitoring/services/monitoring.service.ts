import { api, runtimeRequest, withQuery } from '@/services/api'
import type {
  AlarmEvent,
  AlarmEventsQuery,
  AuditLogPage,
  ProjectMonitoringOverview,
  TagHistoryQuery,
  TagHistoryResponse,
  TagMonitoring,
  TagAlarmDefinition,
} from '../types/monitoring.types'

const project = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`

function historyParams(query: TagHistoryQuery) {
  return { tagIds: query.tagIds.join(','), from: query.from, to: query.to, maxPoints: query.maxPoints, raw: query.raw }
}

export function getProjectMonitoring(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectMonitoringOverview>(`${project(projectId)}/monitoring`, { signal })
}

export function getTagMonitoring(projectId: string, tagId: string, signal?: AbortSignal) {
  return api.get<TagMonitoring>(`${project(projectId)}/tags/${encodeURIComponent(tagId)}/monitoring`, { signal })
}

export function saveTagMonitoring(
  projectId: string,
  tagId: string,
  body: { historyEnabled: boolean; historyDeadband: number; alarms: TagAlarmDefinition[] },
) {
  return api.put<TagMonitoring>(`${project(projectId)}/tags/${encodeURIComponent(tagId)}/monitoring`, body)
}

export function listAlarms(projectId: string, query: AlarmEventsQuery, signal?: AbortSignal) {
  return api.get<AlarmEvent[]>(withQuery(`${project(projectId)}/alarms`, { ...query }), { signal })
}

export function acknowledgeAlarms(projectId: string, eventIds?: string[]) {
  return api.post<{ acknowledged: number }>(`${project(projectId)}/alarms/ack`, eventIds ? { eventIds } : {})
}

export function getTagHistory(projectId: string, query: TagHistoryQuery, signal?: AbortSignal) {
  return api.get<TagHistoryResponse>(withQuery(`${project(projectId)}/tag-history`, historyParams(query)), { signal })
}

export function listRuntimeAlarms(projectId: string, query: AlarmEventsQuery, signal?: AbortSignal) {
  return runtimeRequest<AlarmEvent[]>(projectId, withQuery('/alarms', { ...query }), { signal })
}

export function acknowledgeRuntimeAlarms(projectId: string, eventIds?: string[]) {
  return runtimeRequest<{ acknowledged: number }>(projectId, '/alarms/ack', {
    method: 'POST',
    body: eventIds ? { eventIds } : {},
  })
}

export function getRuntimeTagHistory(projectId: string, query: TagHistoryQuery, signal?: AbortSignal) {
  return runtimeRequest<TagHistoryResponse>(projectId, withQuery('/tag-history', historyParams(query)), { signal })
}

export function listAuditLogs(
  query: { projectId?: string; action?: string; from?: string; to?: string; before?: string; limit?: number },
  signal?: AbortSignal,
) {
  return api.get<AuditLogPage>(withQuery('/audit-logs', query), { signal })
}
