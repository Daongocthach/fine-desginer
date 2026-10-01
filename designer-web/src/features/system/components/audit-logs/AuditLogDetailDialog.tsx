import { useState } from 'react'
import { Check, ClipboardList, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { formatRelativeTime } from '@/utils/date.utils'
import { getRoleLabel } from '@/utils/role-label'
import type { AuditLogEntry } from '../../types'
import { auditActionLabel } from '../../utils/audit-log.utils'
import { AuditSeverityBadge } from './AuditBadges'

const panelClassName = 'bg-slate-50 rounded-xl border border-slate-200 dark:bg-[#080f1c] dark:border-slate-800'

export function AuditLogDetailDialog({ entry, onClose }: { entry: AuditLogEntry | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      {entry && (
        <DialogContent className="w-full max-w-2xl max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0 bg-white border-slate-200 dark:bg-[#0d1627] dark:border-slate-700/80">
          <AuditLogDetail key={entry.id} entry={entry} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  )
}

function AuditLogDetail({ entry, onClose }: { entry: AuditLogEntry; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [copied, setCopied] = useState(false)

  const copyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(entry, null, 2))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5 bg-slate-50 dark:border-slate-800 dark:bg-[#080f1c]">
        <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
          <ClipboardList size={18} aria-hidden="true" />
        </div>
        <div>
          <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>{t('auditLogs.modal.title')}</span>
            <span className="font-mono text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 dark:text-blue-400 dark:bg-blue-950/60 dark:border-blue-800/60">
              {entry.id}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            {entry.timestamp} ({formatRelativeTime(entry.timestamp, i18n.language)})
          </DialogDescription>
        </div>
      </div>

      <div className="p-6 overflow-y-auto space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className={`${panelClassName} p-3`}>
            <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.operator')}</div>
            <div className="font-semibold text-slate-900 dark:text-white">{entry.user.displayName}</div>
            <div className="text-[11px] text-slate-500">
              {entry.user.username} ({getRoleLabel(t, entry.user.role)})
            </div>
          </div>
          <div className={`${panelClassName} p-3`}>
            <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.ip')}</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white">{entry.ipAddress}</div>
            <div className="text-[11px] text-slate-500 truncate" title={entry.clientInfo}>
              {entry.clientInfo || t('auditLogs.modal.internalClient')}
            </div>
          </div>
          <div className={`${panelClassName} p-3`}>
            <div className="text-slate-500 dark:text-slate-400 mb-1">{t('auditLogs.modal.severity')}</div>
            <div className="pt-0.5">
              <AuditSeverityBadge severity={entry.severity} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1 capitalize">
              {t('table.status')}: {entry.status}
            </div>
          </div>
        </div>

        <div className={`${panelClassName} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.modal.category')}:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {auditActionLabel(t, entry.action)} ({entry.action})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.modal.resource')}:</span>
            <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">{entry.targetResource}</span>
          </div>
          {entry.details.screenName && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{t('auditLogs.categories.SCREEN')}:</span>
              <span className="text-slate-800 dark:text-slate-200">{entry.details.screenName}</span>
            </div>
          )}
          {entry.details.reason && (
            <div className="flex items-start justify-between gap-4 pt-1 border-t border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">{t('auditLogs.modal.desc')}:</span>
              <span className="text-slate-700 dark:text-slate-300 text-right">{entry.details.reason}</span>
            </div>
          )}
        </div>

        {entry.details.oldValue !== undefined && entry.details.newValue !== undefined && (
          <div className={`${panelClassName} p-4`}>
            <div className="text-slate-600 dark:text-slate-400 font-semibold mb-2 uppercase tracking-wider text-[11px]">
              {t('auditLogs.modal.stateDiff')}
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/40">
                <div className="text-rose-600 dark:text-rose-400 text-[10px] uppercase font-sans">
                  {t('auditLogs.modal.before')}
                </div>
                <div className="text-rose-700 dark:text-rose-300 text-sm font-bold mt-0.5">
                  {String(entry.details.oldValue)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                <div className="text-emerald-600 dark:text-emerald-400 text-[10px] uppercase font-sans">
                  {t('auditLogs.modal.after')}
                </div>
                <div className="text-emerald-700 dark:text-emerald-300 text-sm font-bold mt-0.5">
                  {String(entry.details.newValue)}
                </div>
              </div>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              {t('auditLogs.modal.rawPayload')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void copyJson()}
              className="gap-1 text-primary h-6 px-2 text-[11px]"
            >
              {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              <span>{copied ? t('auditLogs.modal.copied') : t('auditLogs.modal.copyJson')}</span>
            </Button>
          </div>
          <pre className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[11px] text-slate-800 font-mono overflow-x-auto max-h-48 leading-relaxed dark:bg-[#050a14] dark:border-slate-800 dark:text-slate-300">
            {JSON.stringify(entry, null, 2)}
          </pre>
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end dark:border-slate-800 dark:bg-[#080f1c]">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {t('auditLogs.modal.close')}
        </Button>
      </div>
    </>
  )
}
