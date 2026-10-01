import { cn } from '@/utils/cn'

interface HealthResponsePreviewProps {
  title: string
  statusLabel: string
  ok: boolean
  payload: unknown
}

/** Raw response of a health endpoint, for troubleshooting. */
export function HealthResponsePreview({ title, statusLabel, ok, payload }: HealthResponsePreviewProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
        <span className="text-[11px] font-mono text-muted-foreground">{statusLabel}</span>
      </div>
      <pre
        className={cn(
          'p-3 rounded-md text-xs font-mono overflow-x-auto border',
          ok
            ? 'bg-muted/50 border-border text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-500/5 border-rose-500/20 text-rose-700 dark:text-rose-400',
        )}
      >
        {JSON.stringify(payload, null, 2)}
      </pre>
    </div>
  )
}
