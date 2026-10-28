export const ALARM_KINDS = ['HIHI', 'HI', 'LO', 'LOLO', 'ON', 'OFF', 'EQ', 'NE'] as const
export type AlarmKind = (typeof ALARM_KINDS)[number]

export interface TagAlarmDefinition {
  id?: string
  kind: AlarmKind
  limit?: number | null
  limitText?: string | null
  deadband?: number
  delayMs?: number
  /** 1 = critical … 4 = low. */
  priority?: number
  message: string
  enabled?: boolean
}

export interface TagMonitoring {
  id: string
  historyEnabled: boolean
  historyDeadband: number
  alarms: TagAlarmDefinition[]
}

export interface ProjectMonitoringOverview {
  alarmCounts: Record<string, number>
  historizedTagIds: string[]
}

export type AlarmEventState = 'ACTIVE' | 'CLEARED_UNACKED' | 'CLOSED'

export interface AlarmEvent {
  id: string
  alarmId: string
  tagId: string
  tagName: string | null
  priority: number
  message: string
  value: unknown
  raisedAt: string
  clearedAt: string | null
  ackedAt: string | null
  ackedBy: string | null
  state: AlarmEventState
}

export interface AlarmEventsQuery {
  view?: 'active' | 'history'
  from?: string
  to?: string
  limit?: number
}

export interface TagHistoryPoint {
  ts: number
  value: number | string | null
  quality: string
}

export interface TagHistorySeries {
  tagId: string
  name: string
  unit: string | null
  historyEnabled: boolean
  /** More samples than requested: each time bucket gives its lowest and highest value. */
  aggregated: boolean
  /** Raw export cut at the server limit. */
  truncated: boolean
  points: TagHistoryPoint[]
}

export interface TagHistoryResponse {
  from: string
  to: string
  series: TagHistorySeries[]
}

export interface TagHistoryQuery {
  tagIds: string[]
  from: string
  to?: string
  maxPoints?: number
  /** Every stored sample (export), instead of at most `maxPoints`. */
  raw?: boolean
}

export interface AuditLogEntry {
  id: string
  projectId: string | null
  userId: string | null
  actor: string | null
  action: string
  target: string | null
  detail: Record<string, unknown>
  ip: string | null
  createdAt: string
}

export interface AuditLogPage {
  items: AuditLogEntry[]
  nextBefore: string | null
}

/**
 * Where alarm and history widgets get their data: the runtime API (runtime
 * page), the designer API (preview), or nothing (design canvas: sample data).
 */
export interface MonitoringSource {
  key: string
  alarms?: (projectId: string, query: AlarmEventsQuery, signal?: AbortSignal) => Promise<AlarmEvent[]>
  acknowledge?: (projectId: string, eventIds?: string[]) => Promise<{ acknowledged: number }>
  history?: (projectId: string, query: TagHistoryQuery, signal?: AbortSignal) => Promise<TagHistoryResponse>
}
