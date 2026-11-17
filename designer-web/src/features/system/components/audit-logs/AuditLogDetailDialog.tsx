import { useState } from 'react'
import { Check, ClipboardList, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatRelativeTime } from '@/utils/date.utils'
import { getRoleLabel } from '@/utils/role-label'
import type { AuditLogEntry } from '../../types'
import { auditActionLabel } from '../../utils/audit-log.utils'
import { AuditSeverityBadge } from './AuditBadges'
import { copyText } from '@/features/settings/utils/clipboard'

const panelClassName = 'bg-muted/50 rounded-xl border border-border'

export function AuditLogDetailDialog({ entry, onClose }: { entry: AuditLogEntry | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      {entry && (
        <DialogContent className="w-full max-w-2xl max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0 bg-card border-border">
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
    if (!(await copyText(JSON.stringify(entry, null, 2)))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="px-6 py-4 border-b border-border flex items-center gap-2.5 bg-muted/50">
        <div className="p-2 rounded-xl bg-primary/10 border border-primary/25 text-primary">
          <ClipboardList size={18} aria-hidden="true" />
        </div>
        <div>
          <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <span>{t('auditLogs.modal.title')}</span>
            <span className="font-mono text-xs text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/25">
              {entry.id}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {entry.timestamp} ({formatRelativeTime(entry.timestamp, i18n.language)})
          </DialogDescription>
        </div>
      </div>

      <div className="p-6 overflow-y-auto space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className={`${panelClassName} p-3`}>
            <div className="text-muted-foreground mb-1">{t('auditLogs.modal.operator')}</div>
            <div className="font-semibold text-foreground">{entry.user.displayName}</div>
            <div className="text-2xs text-muted-foreground">
              {entry.user.username} ({getRoleLabel(t, entry.user.role)})
            </div>
          </div>
          <div className={`${panelClassName} p-3`}>
            <div className="text-muted-foreground mb-1">{t('auditLogs.modal.ip')}</div>
            <div className="font-mono font-semibold text-foreground">{entry.ipAddress}</div>
            <SimpleTooltip content={entry.clientInfo}>
              <div className="text-2xs text-muted-foreground truncate">
                {entry.clientInfo || t('auditLogs.modal.internalClient')}
              </div>
            </SimpleTooltip>
          </div>
          <div className={`${panelClassName} p-3`}>
            <div className="text-muted-foreground mb-1">{t('auditLogs.modal.severity')}</div>
            <div className="pt-0.5">
              <AuditSeverityBadge severity={entry.severity} />
            </div>
            <div className="text-2xs text-muted-foreground mt-1 capitalize">
              {t('table.status')}: {entry.status}
            </div>
          </div>
        </div>

        <div className={`${panelClassName} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('auditLogs.modal.category')}:</span>
            <span className="font-semibold text-foreground">
              {auditActionLabel(t, entry.action)} ({entry.action})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('auditLogs.modal.resource')}:</span>
            <span className="font-mono text-primary font-semibold">{entry.targetResource}</span>
          </div>
          {entry.details.screenName && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t('auditLogs.categories.SCREEN')}:</span>
              <span className="text-foreground">{entry.details.screenName}</span>
            </div>
          )}
          {entry.details.reason && (
            <div className="flex items-start justify-between gap-4 pt-1 border-t border-border">
              <span className="text-muted-foreground shrink-0">{t('auditLogs.modal.desc')}:</span>
              <span className="text-foreground/80 text-right">{entry.details.reason}</span>
            </div>
          )}
        </div>

        {entry.details.oldValue !== undefined && entry.details.newValue !== undefined && (
          <div className={`${panelClassName} p-4`}>
            <div className="text-foreground/80 font-semibold mb-2 uppercase tracking-wider text-2xs">
              {t('auditLogs.modal.stateDiff')}
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/25">
                <div className="text-destructive text-3xs uppercase font-sans">{t('auditLogs.modal.before')}</div>
                <div className="text-destructive text-sm font-bold mt-0.5">{String(entry.details.oldValue)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-success/10 border border-success/25">
                <div className="text-success text-3xs uppercase font-sans">{t('auditLogs.modal.after')}</div>
                <div className="text-success text-sm font-bold mt-0.5">{String(entry.details.newValue)}</div>
              </div>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-foreground/80 font-semibold uppercase tracking-wider text-2xs">
              {t('auditLogs.modal.rawPayload')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void copyJson()}
              className="gap-1 text-primary h-6 px-2 text-2xs"
            >
              {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
              <span>{copied ? t('auditLogs.modal.copied') : t('auditLogs.modal.copyJson')}</span>
            </Button>
          </div>
          <pre className="bg-muted/50 p-3.5 rounded-xl border border-border text-2xs text-foreground font-mono overflow-x-auto max-h-48 leading-relaxed">
            {JSON.stringify(entry, null, 2)}
          </pre>
        </div>
      </div>

      <div className="px-6 py-3.5 border-t border-border bg-muted/50 flex items-center justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {t('auditLogs.modal.close')}
        </Button>
      </div>
    </>
  )
}
