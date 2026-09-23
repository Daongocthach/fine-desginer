import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ClipboardList,
  Search,
  Download,
  Filter,
  Eye,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Info,
  RotateCcw,
  SlidersHorizontal,
  X,
  Copy,
  Check,
  Shield,
  Tag,
  Bell,
  Monitor,
  UserCheck,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import { MOCK_AUDIT_LOGS } from '../features/system/audit-log.mock'
import type { AuditActionCategory, AuditLogEntry, AuditSeverity } from '../features/system/audit-log.types'

export default function AuditLogsPage() {
  const { t } = useTranslation()
  const [logs, setLogs] = useState<AuditLogEntry[]>(MOCK_AUDIT_LOGS)
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AuditActionCategory>('ALL')
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AuditSeverity>('ALL')
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [copied, setCopied] = useState(false)
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  // Filter logs
  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      // Query filter
      if (query.trim()) {
        const q = query.toLowerCase()
        const matchQuery =
          entry.user.displayName.toLowerCase().includes(q) ||
          entry.user.email.toLowerCase().includes(q) ||
          entry.actionLabel.toLowerCase().includes(q) ||
          entry.action.toLowerCase().includes(q) ||
          entry.targetResource.toLowerCase().includes(q) ||
          entry.details.description.toLowerCase().includes(q) ||
          entry.ipAddress.toLowerCase().includes(q) ||
          entry.id.toLowerCase().includes(q)
        if (!matchQuery) return false
      }

      // Category filter
      if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) {
        return false
      }

      // Severity filter
      if (severityFilter !== 'ALL' && entry.severity !== severityFilter) {
        return false
      }

      return true
    })
  }, [logs, query, categoryFilter, severityFilter])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize))
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredLogs.slice(start, start + pageSize)
  }, [filteredLogs, currentPage, pageSize])

  // Quick stats
  const stats = useMemo(() => {
    return {
      total: logs.length,
      tagOps: logs.filter((l) => l.category === 'TAG_OPERATION').length,
      alarms: logs.filter((l) => l.category === 'ALARM').length,
      criticals: logs.filter((l) => l.severity === 'CRITICAL').length,
    }
  }, [logs])

  // Reset all filters
  const handleResetFilters = () => {
    setQuery('')
    setCategoryFilter('ALL')
    setSeverityFilter('ALL')
    setCurrentPage(1)
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Mã Sự Kiện',
      'Thời Gian',
      'Người Dùng',
      'Email',
      'Vai Trò',
      'Phân Loại',
      'Hành Động',
      'Tài Nguyên',
      'Mô Tả',
      'Giá Trị Cũ',
      'Giá Trị Mới',
      'Mức Độ',
      'IP',
    ]
    const rows = filteredLogs.map((l) => [
      l.id,
      l.timestamp,
      `"${l.user.displayName}"`,
      l.user.email,
      l.user.role,
      l.category,
      `"${l.actionLabel}"`,
      `"${l.targetResource}"`,
      `"${l.details.description.replace(/"/g, '""')}"`,
      `"${String(l.details.oldValue ?? '').replace(/"/g, '""')}"`,
      `"${String(l.details.newValue ?? '').replace(/"/g, '""')}"`,
      l.severity,
      l.ipAddress,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    link.remove()

    setExportNotice(`Đã xuất thành công ${filteredLogs.length} bản ghi sang file CSV.`)
    setTimeout(() => setExportNotice(null), 4000)
  }

  // Export JSON
  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredLogs, null, 2))
    const link = document.createElement('a')
    link.setAttribute('href', dataStr)
    link.setAttribute('download', `audit_logs_${new Date().toISOString().slice(0, 10)}.json`)
    document.body.appendChild(link)
    link.click()
    link.remove()

    setExportNotice(`Đã xuất thành công ${filteredLogs.length} bản ghi sang file JSON.`)
    setTimeout(() => setExportNotice(null), 4000)
  }

  // Copy JSON metadata in modal
  const handleCopyJson = () => {
    if (!selectedEntry) return
    navigator.clipboard.writeText(JSON.stringify(selectedEntry, null, 2))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <DashboardLayout
      title={t('auditLogs.title')}
      breadcrumb={t('auditLogs.breadcrumb')}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors dark:text-slate-300 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 dark:border-slate-700"
          >
            <Download size={14} />
            <span>{t('auditLogs.exportCsv')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors dark:text-slate-300 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 dark:border-slate-700"
          >
            <Download size={14} />
            <span>Xuất JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setLogs([...MOCK_AUDIT_LOGS])}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors shadow-sm"
          >
            <RotateCcw size={14} />
            <span>{t('common.refresh')}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Notice Banner */}
        {exportNotice && (
          <div className="flex items-center justify-between p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm dark:bg-emerald-950/60 dark:border-emerald-800/70 dark:text-emerald-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{exportNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 text-xs px-2 py-1"
            >
              {t('common.close')}
            </button>
          </div>
        )}

        {/* Quick Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('auditLogs.stats.total')}</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stats.total}</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Lưu vết bất biến</div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
              <ClipboardList size={20} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('auditLogs.stats.tagOps')}</div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{stats.tagOps}</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Lệnh can thiệp PLC</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-400">
              <Tag size={20} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('auditLogs.stats.alarms')}</div>
              <div className="text-2xl font-bold text-cyan-600 dark:text-cyan-400 mt-1">{stats.alarms}</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Xác nhận / Triệt tiêu</div>
            </div>
            <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 dark:bg-cyan-500/10 dark:border-cyan-500/20 dark:text-cyan-400">
              <Bell size={20} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('auditLogs.stats.critical')}</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{stats.criticals}</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Cần chú ý kiểm tra</div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-400">
              <AlertOctagon size={20} />
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
            {/* Search Input */}
            <div className="relative w-full md:max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder={t('auditLogs.searchPlaceholder')}
                className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none dark:bg-[#080f1c] dark:border-slate-700/80 dark:text-slate-200 dark:placeholder-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-start md:justify-end">
              {/* Category Select */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 dark:bg-[#080f1c] dark:border-slate-700/80 dark:text-slate-400">
                <Filter size={13} className="text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.columns.category')}:</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as 'ALL' | AuditActionCategory)
                    setCurrentPage(1)
                  }}
                  className="bg-transparent text-blue-600 dark:text-blue-400 font-medium outline-none cursor-pointer"
                >
                  <option value="ALL" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.ALL')}
                  </option>
                  <option
                    value="TAG_OPERATION"
                    className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200"
                  >
                    {t('auditLogs.categories.TAG_OPERATION')}
                  </option>
                  <option value="ALARM" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.ALARM')}
                  </option>
                  <option value="AUTH" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.AUTH')}
                  </option>
                  <option value="SYSTEM" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.SYSTEM')}
                  </option>
                  <option value="SCREEN" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.SCREEN')}
                  </option>
                  <option value="USER_ROLE" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.categories.USER_ROLE')}
                  </option>
                </select>
              </div>

              {/* Severity Select */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-700 dark:bg-[#080f1c] dark:border-slate-700/80 dark:text-slate-400">
                <SlidersHorizontal size={13} className="text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.severities.label')}</span>
                <select
                  value={severityFilter}
                  onChange={(e) => {
                    setSeverityFilter(e.target.value as 'ALL' | AuditSeverity)
                    setCurrentPage(1)
                  }}
                  className="bg-transparent text-blue-600 dark:text-blue-400 font-medium outline-none cursor-pointer"
                >
                  <option value="ALL" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.severities.ALL')}
                  </option>
                  <option value="INFO" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.severities.INFO')}
                  </option>
                  <option value="SUCCESS" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.severities.SUCCESS')}
                  </option>
                  <option value="WARNING" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.severities.WARNING')}
                  </option>
                  <option value="CRITICAL" className="bg-white text-slate-900 dark:bg-[#0b1424] dark:text-slate-200">
                    {t('auditLogs.severities.CRITICAL')}
                  </option>
                </select>
              </div>

              {(query || categoryFilter !== 'ALL' || severityFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors dark:text-slate-400 dark:hover:text-white dark:bg-slate-800/60 dark:hover:bg-slate-700/60 dark:border-slate-700"
                >
                  {t('auditLogs.resetFilters')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Audit Logs Table */}
        <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:bg-[#080f1c] dark:text-slate-400 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.timeEvent')}</th>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.operator')}</th>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.category')}</th>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.targetResource')}</th>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.changeDetail')}</th>
                  <th className="px-4 py-3.5">{t('auditLogs.columns.severity')}</th>
                  <th className="px-4 py-3.5 text-right">{t('auditLogs.columns.detail')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400">
                      <div className="max-w-sm mx-auto flex flex-col items-center">
                        <div className="p-3 rounded-full bg-slate-100 text-slate-400 mb-3 dark:bg-slate-800/60">
                          <ClipboardList size={28} />
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t('auditLogs.empty.title')}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          {t('auditLogs.empty.desc')}
                        </p>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="mt-3 px-3 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 bg-blue-50 border border-blue-200 rounded-lg dark:text-blue-400 dark:hover:text-blue-300 dark:bg-blue-950/40 dark:border-blue-800/40"
                        >
                          {t('auditLogs.empty.clearFilters')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50 transition-colors text-slate-700 dark:hover:bg-slate-800/30 dark:text-slate-300"
                    >
                      {/* Timestamp & ID */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
                            {entry.timestamp}
                          </span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <span className="font-mono text-slate-400 dark:text-slate-500">{entry.id}</span>
                            <span>•</span>
                            <span>{entry.relativeTime}</span>
                          </span>
                        </div>
                      </td>

                      {/* Operator User */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-blue-600 border border-blue-700/50 dark:border-blue-500/50 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-sm">
                            {entry.user.avatarInitials}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[140px]">
                              {entry.user.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                              {entry.user.role} • {entry.ipAddress}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Category & Action */}
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <CategoryBadge category={entry.category} />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                            {entry.actionLabel}
                          </span>
                        </div>
                      </td>

                      {/* Target Resource */}
                      <td className="px-4 py-3.5">
                        <span
                          className="font-mono text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded-md border border-blue-200 inline-block max-w-[200px] truncate dark:text-blue-300 dark:bg-blue-950/40 dark:border-blue-800/40"
                          title={entry.targetResource}
                        >
                          {entry.targetResource}
                        </span>
                      </td>

                      {/* Details / Diff */}
                      <td className="px-4 py-3.5 max-w-[280px]">
                        <p
                          className="text-xs text-slate-700 dark:text-slate-300 truncate"
                          title={entry.details.description}
                        >
                          {entry.details.description}
                        </p>
                        {entry.details.oldValue !== undefined && entry.details.newValue !== undefined && (
                          <div className="flex items-center gap-1.5 mt-1 font-mono text-[11px]">
                            <span className="text-rose-600 line-through bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded dark:text-rose-400 dark:bg-rose-950/40 dark:border-transparent">
                              {String(entry.details.oldValue)}
                            </span>
                            <span className="text-slate-400">→</span>
                            <span className="text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-transparent">
                              {String(entry.details.newValue)}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Severity Badge */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <SeverityBadge severity={entry.severity} />
                      </td>

                      {/* Inspect Action */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(entry)}
                          aria-label={`${t('auditLogs.viewDetail')} ${entry.id}`}
                          className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors inline-flex items-center gap-1 text-xs dark:text-slate-400 dark:hover:text-white dark:bg-slate-800/60 dark:hover:bg-slate-700/80 dark:border-slate-700/80"
                        >
                          <Eye size={14} />
                          <span className="hidden sm:inline">{t('auditLogs.columns.detail')}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="bg-slate-50 px-4 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:bg-[#080f1c] dark:border-slate-800 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>{t('auditLogs.showingLabel')}</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="bg-white border border-slate-300 rounded px-2 py-1 text-slate-800 outline-none dark:bg-[#0d1627] dark:border-slate-700/80 dark:text-slate-200"
              >
                <option value={10}>{t('auditLogs.rowsLabel', { count: 10 })}</option>
                <option value={20}>{t('auditLogs.rowsLabel', { count: 20 })}</option>
                <option value={50}>{t('auditLogs.rowsLabel', { count: 50 })}</option>
              </select>
              <span>
                {t('auditLogs.outOfTotal')} <strong className="text-slate-900 dark:text-white">{filteredLogs.length}</strong> {t('auditLogs.recordsLabel')}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 rounded-lg border border-slate-300 text-slate-700 transition-colors dark:bg-slate-800/80 dark:hover:bg-slate-700/80 dark:border-slate-700 dark:text-slate-300"
              >
                {t('pagination.previous')}
              </button>
              <span>
                {t('pagination.page')} <strong className="text-slate-900 dark:text-white">{currentPage}</strong> / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 rounded-lg border border-slate-300 text-slate-700 transition-colors dark:bg-slate-800/80 dark:hover:bg-slate-700/80 dark:border-slate-700 dark:text-slate-300"
              >
                {t('pagination.next')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Inspector Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in-50 duration-200 dark:bg-[#0d1627] dark:border-slate-700/80">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 dark:border-slate-800 dark:bg-[#080f1c]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
                  <ClipboardList size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{t('auditLogs.modal.title')}</span>
                    <span className="font-mono text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 dark:text-blue-400 dark:bg-blue-950/60 dark:border-blue-800/60">
                      {selectedEntry.id}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedEntry.timestamp} ({selectedEntry.relativeTime})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label={t('common.close')}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.operator')}</div>
                  <div className="font-semibold text-slate-900 dark:text-white">{selectedEntry.user.displayName}</div>
                  <div className="text-[11px] text-slate-500">
                    {selectedEntry.user.email} ({selectedEntry.user.role})
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.ip')}</div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    {selectedEntry.ipAddress}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate" title={selectedEntry.clientInfo}>
                    {selectedEntry.clientInfo || 'Internal SCADA'}
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.severity')}</div>
                  <div className="pt-0.5">
                    <SeverityBadge severity={selectedEntry.severity} />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 capitalize">{t('table.status')}: {selectedEntry.status}</div>
                </div>
              </div>

              {/* Action and Target */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.modal.category')}:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {selectedEntry.actionLabel} ({selectedEntry.action})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.modal.resource')}:</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                    {selectedEntry.targetResource}
                  </span>
                </div>
                {selectedEntry.details.screenName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.categories.SCREEN')}:</span>
                    <span className="text-slate-800 dark:text-slate-200">{selectedEntry.details.screenName}</span>
                  </div>
                )}
                {selectedEntry.details.reason && (
                  <div className="flex items-start justify-between gap-4 pt-1 border-t border-slate-200 dark:border-slate-800/60">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">{t('auditLogs.modal.desc')}:</span>
                    <span className="text-slate-700 dark:text-slate-300 text-right">
                      {selectedEntry.details.reason}
                    </span>
                  </div>
                )}
              </div>

              {/* Diff Values if any */}
              {selectedEntry.details.oldValue !== undefined && selectedEntry.details.newValue !== undefined && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800">
                  <div className="text-slate-600 dark:text-slate-400 font-semibold mb-2 uppercase tracking-wider text-[11px]">
                    {t('auditLogs.modal.stateDiff')}
                  </div>
                  <div className="grid grid-cols-2 gap-3 font-mono">
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/40">
                      <div className="text-rose-600 dark:text-rose-400 text-[10px] uppercase font-sans">
                        {t('auditLogs.modal.before')}
                      </div>
                      <div className="text-rose-700 dark:text-rose-300 text-sm font-bold mt-0.5">
                        {String(selectedEntry.details.oldValue)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                      <div className="text-emerald-600 dark:text-emerald-400 text-[10px] uppercase font-sans">
                        {t('auditLogs.modal.after')}
                      </div>
                      <div className="text-emerald-700 dark:text-emerald-300 text-sm font-bold mt-0.5">
                        {String(selectedEntry.details.newValue)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* JSON Payload viewer */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                    Dữ liệu thô (JSON Payload & Trace Metadata)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
                  >
                    {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    <span>{copied ? 'Đã sao chép' : 'Sao chép JSON'}</span>
                  </button>
                </div>
                <pre className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[11px] text-slate-800 font-mono overflow-x-auto max-h-48 leading-relaxed dark:bg-[#050a14] dark:border-slate-800 dark:text-slate-300">
                  {JSON.stringify(selectedEntry, null, 2)}
                </pre>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end dark:border-slate-800 dark:bg-[#080f1c]">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-transparent"
              >
                {t('auditLogs.modal.close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

function CategoryBadge({ category }: { category: AuditActionCategory }) {
  switch (category) {
    case 'TAG_OPERATION':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60">
          <Tag size={10} /> Thao tác Tag
        </span>
      )
    case 'ALARM':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/60">
          <Bell size={10} /> Báo động
        </span>
      )
    case 'AUTH':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/60">
          <Shield size={10} /> Bảo mật & Auth
        </span>
      )
    case 'SCREEN':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/60">
          <Monitor size={10} /> Màn hình HMI
        </span>
      )
    case 'USER_ROLE':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60">
          <UserCheck size={10} /> Phân quyền
        </span>
      )
    case 'SYSTEM':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/80">
          <SlidersHorizontal size={10} /> Hệ thống
        </span>
      )
  }
}

function SeverityBadge({ severity }: { severity: AuditSeverity }) {
  switch (severity) {
    case 'CRITICAL':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/80 dark:text-rose-400 dark:border-rose-800/70">
          <AlertOctagon size={11} /> CRITICAL
        </span>
      )
    case 'WARNING':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/80 dark:text-amber-400 dark:border-amber-800/70">
          <AlertTriangle size={11} /> WARNING
        </span>
      )
    case 'SUCCESS':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-400 dark:border-emerald-800/70">
          <CheckCircle2 size={11} /> SUCCESS
        </span>
      )
    case 'INFO':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/80 dark:text-blue-400 dark:border-blue-800/70">
          <Info size={11} /> INFO
        </span>
      )
  }
}
