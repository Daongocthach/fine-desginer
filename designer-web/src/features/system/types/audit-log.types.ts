export type AuditActionCategory = 'TAG_OPERATION' | 'ALARM' | 'AUTH' | 'SYSTEM' | 'SCREEN' | 'USER_ROLE'

export type AuditSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL'

export type AuditStatus = 'SUCCESS' | 'FAILURE' | 'PENDING'

export interface AuditUser {
  id: string
  displayName: string
  username: string
  role: string
  avatarInitials: string
}

export interface AuditLogDetails {
  description: string
  oldValue?: string | number | boolean
  newValue?: string | number | boolean
  reason?: string
  screenName?: string
  ipAddress?: string
  metadata?: Record<string, unknown>
}

export interface AuditLogEntry {
  id: string
  /** Local date and time, `YYYY-MM-DD HH:mm:ss`. */
  timestamp: string
  user: AuditUser
  category: AuditActionCategory
  /** Action code; its label comes from `auditLogs.actions.<code>`. */
  action: string
  targetResource: string
  details: AuditLogDetails
  ipAddress: string
  status: AuditStatus
  severity: AuditSeverity
  clientInfo?: string
}

export interface AuditLogFilterState {
  query: string
  category: 'ALL' | AuditActionCategory
  severity: 'ALL' | AuditSeverity
  dateRange: 'ALL' | 'TODAY' | '24H' | '7D' | '30D'
}
