import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

/**
 * Read-only detail blocks shared by the data dialogs (tag manager, OPC UA
 * browser, Modbus): a titled section, a bordered label/value list and a
 * compact badge for data types and access modes.
 */

export function DetailSection({
  title,
  children,
  className,
}: {
  title: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-2.5', className)}>
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      {children}
    </section>
  )
}

export interface DetailRow {
  label: string
  value: ReactNode
  /** Monospaced value (addresses, identifiers, raw values). */
  mono?: boolean
  /** Text shown on hover; defaults to the value when it is a string. */
  title?: string
}

export function DetailList({ rows, className }: { rows: DetailRow[]; className?: string }) {
  return (
    <dl
      className={cn(
        'divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-background text-xs',
        className,
      )}
    >
      {rows.map(({ label, value, mono, title }) => (
        <div key={label} className="flex min-h-10 items-center justify-between gap-4 px-3.5 py-2">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              'min-w-0 truncate text-right font-medium text-foreground',
              mono && 'font-mono text-[11px] tabular-nums',
            )}
            title={title ?? (typeof value === 'string' ? value : undefined)}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const DETAIL_BADGE_TONE = {
  primary: 'bg-primary/10 text-primary',
  neutral: 'bg-muted text-muted-foreground',
} as const

/** Short uppercase code such as FLOAT, INT16 or READ_WRITE. */
export function DetailBadge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: keyof typeof DETAIL_BADGE_TONE
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-md px-1.5 font-mono text-[10px] font-semibold tracking-wide whitespace-nowrap',
        DETAIL_BADGE_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
