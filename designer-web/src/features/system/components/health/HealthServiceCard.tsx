import type { ComponentType, ReactNode } from 'react'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'

export interface HealthServiceRow {
  label: string
  value: ReactNode
  /** Latency-style values are highlighted. */
  highlight?: boolean
  title?: string
  valueClassName?: string
}

interface HealthServiceCardProps {
  icon: ComponentType<{ size?: number }>
  iconClassName: string
  title: string
  status: { variant: 'active' | 'destructive' | 'offline'; dotClassName: string; label: string }
  rows: HealthServiceRow[]
  footer: string
}

/** One subsystem on the system health page. */
export function HealthServiceCard({ icon: Icon, iconClassName, title, status, rows, footer }: HealthServiceCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between shadow-xs">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={cn('p-2 rounded-md', iconClassName)}>
              <Icon size={18} />
            </div>
            <span className="text-sm font-semibold text-foreground">{title}</span>
          </div>
          <Badge variant={status.variant}>
            <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full', status.dotClassName)} />
            <span>{status.label}</span>
          </Badge>
        </div>
        <dl className="space-y-1.5 text-xs text-muted-foreground">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between gap-3">
              <dt>{row.label}:</dt>
              <dd
                title={row.title}
                className={cn(
                  'font-mono',
                  row.highlight ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-foreground',
                  row.valueClassName,
                )}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-3 pt-2.5 border-t border-border text-[11px] text-muted-foreground truncate" title={footer}>
        {footer}
      </div>
    </div>
  )
}
