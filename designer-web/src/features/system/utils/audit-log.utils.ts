import type { TFunction } from 'i18next'
import type { AuditActionCategory, AuditLogEntry, AuditSeverity } from '../types'

export type AuditCategoryFilter = 'ALL' | AuditActionCategory
export type AuditSeverityFilter = 'ALL' | AuditSeverity

export const AUDIT_CATEGORY_FILTERS: readonly AuditCategoryFilter[] = [
  'ALL',
  'TAG_OPERATION',
  'ALARM',
  'AUTH',
  'SYSTEM',
  'SCREEN',
  'USER_ROLE',
]

export const AUDIT_SEVERITY_FILTERS: readonly AuditSeverityFilter[] = ['ALL', 'INFO', 'SUCCESS', 'WARNING', 'CRITICAL']

export const AUDIT_PAGE_SIZE_OPTIONS = [10, 20, 50] as const

/** Label of an action code in the UI language; unknown codes are shown as they are. */
export function auditActionLabel(t: TFunction, action: string): string {
  return t(`auditLogs.actions.${action}`, { defaultValue: action })
}

export function filterAuditLogs(
  logs: readonly AuditLogEntry[],
  query: string,
  category: AuditCategoryFilter,
  severity: AuditSeverityFilter,
  actionLabel: (action: string) => string = (action) => action,
): AuditLogEntry[] {
  const normalized = query.trim().toLowerCase()
  return logs.filter((entry) => {
    if (normalized) {
      const haystack = [
        entry.user.displayName,
        entry.user.username,
        actionLabel(entry.action),
        entry.action,
        entry.targetResource,
        entry.details.description,
        entry.ipAddress,
        entry.id,
      ]
      if (!haystack.some((value) => value.toLowerCase().includes(normalized))) return false
    }
    if (category !== 'ALL' && entry.category !== category) return false
    return severity === 'ALL' || entry.severity === severity
  })
}

export function auditLogStats(logs: readonly AuditLogEntry[]) {
  return {
    total: logs.length,
    tagOps: logs.filter((entry) => entry.category === 'TAG_OPERATION').length,
    alarms: logs.filter((entry) => entry.category === 'ALARM').length,
    criticals: logs.filter((entry) => entry.severity === 'CRITICAL').length,
  }
}

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

/** CSV with a BOM so spreadsheet apps detect UTF-8; column titles follow the UI language. */
export function auditLogsToCsv(logs: readonly AuditLogEntry[], t: TFunction): string {
  const headers = [
    t('auditLogs.export.id'),
    t('auditLogs.export.time'),
    t('auditLogs.export.user'),
    t('auditLogs.export.username'),
    t('auditLogs.export.role'),
    t('auditLogs.export.category'),
    t('auditLogs.export.action'),
    t('auditLogs.export.resource'),
    t('auditLogs.export.description'),
    t('auditLogs.export.oldValue'),
    t('auditLogs.export.newValue'),
    t('auditLogs.export.severity'),
    t('auditLogs.export.ip'),
  ]
  const rows = logs.map((entry) =>
    [
      entry.id,
      entry.timestamp,
      entry.user.displayName,
      entry.user.username,
      entry.user.role,
      entry.category,
      auditActionLabel(t, entry.action),
      entry.targetResource,
      entry.details.description,
      entry.details.oldValue,
      entry.details.newValue,
      entry.severity,
      entry.ipAddress,
    ].map(csvCell),
  )
  return '\uFEFF' + [headers.map(csvCell), ...rows].map((row) => row.join(',')).join('\n')
}

/** Starts a browser download of `content`. */
export function downloadTextFile(content: string, fileName: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
