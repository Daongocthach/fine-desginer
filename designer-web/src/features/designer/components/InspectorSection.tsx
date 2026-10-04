import { useId, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Switch } from '@/common/components/ui/switch'
import { cn } from '@/utils/cn'
import { useInspectorSection } from '../hooks/useInspectorSections'

interface InspectorSectionProps {
  /** Key of the remembered open/closed state, e.g. `operation.data`. */
  id: string
  title: string
  icon?: ReactNode
  /** Short status shown next to the title (count, summary, dot); stays visible while collapsed. */
  meta?: ReactNode
  /** Action element displayed on the right of the header row (e.g. an Add button). */
  action?: ReactNode
  defaultOpen?: boolean
  /** `nested` is a collapsible block inside a group (e.g. translations inside Content). */
  level?: 'group' | 'nested'
  children: ReactNode
}

/**
 * Collapsible group of the right sidebar. The header is a disclosure button
 * (`aria-expanded`/`aria-controls`); the content unmounts while closed, so
 * inputs that commit on blur commit before it closes (the click moves focus
 * to the header first).
 */
export function InspectorSection({
  id,
  title,
  icon,
  meta,
  action,
  defaultOpen = true,
  level = 'group',
  children,
}: InspectorSectionProps) {
  const [open, setOpen] = useInspectorSection(id, defaultOpen)
  const contentId = useId()
  const headingId = useId()
  const nested = level === 'nested'
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        nested ? 'rounded-lg border border-border/70 bg-muted/20' : 'border-b border-border/60 last:border-b-0',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between transition-colors',
          nested ? 'h-7 rounded-lg px-2 hover:bg-muted/50' : 'h-8.5 px-3 hover:bg-muted/40',
        )}
      >
        <h3 id={headingId} className="m-0 h-full min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={contentId}
            onClick={() => setOpen(!open)}
            className={cn(
              'flex h-full w-full min-w-0 items-center justify-between gap-1.5 text-left cursor-pointer outline-none select-none',
              nested ? 'text-xs font-medium text-foreground' : 'text-[13px] font-bold text-foreground tracking-normal',
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {nested && (
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  className={cn('shrink-0 text-muted-foreground/70 transition-transform', open && 'rotate-90')}
                />
              )}
              {icon}
              <span className="truncate">{title}</span>
            </span>
            <span className="flex min-w-0 shrink items-center gap-1.5 font-normal">
              {meta}
              {!nested && !action && (
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={cn(
                    'shrink-0 text-muted-foreground/70 transition-transform duration-200',
                    !open && '-rotate-90',
                  )}
                />
              )}
            </span>
          </button>
        </h3>
        {action && (
          <div
            className="flex shrink-0 items-center gap-1.5 pl-1.5"
            onClick={(e) => {
              e.stopPropagation()
              if (!open) setOpen(true)
            }}
          >
            {action}
            {!nested && (
              <button
                type="button"
                aria-label={open ? 'Collapse' : 'Expand'}
                onClick={(e) => {
                  e.stopPropagation()
                  setOpen(!open)
                }}
                className="cursor-pointer rounded p-0.5 text-muted-foreground/70 transition-colors hover:text-foreground"
              >
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className={cn('shrink-0 transition-transform duration-200', !open && '-rotate-90')}
                />
              </button>
            )}
          </div>
        )}
      </div>
      {open && (
        <div id={contentId} className={cn('space-y-2.5', nested ? 'px-2 pb-2' : 'px-3 pb-3 pt-0.5')}>
          {children}
        </div>
      )}
    </section>
  )
}

/** Titled block inside a group (not collapsible), e.g. Background or Border inside Appearance. */
export function InspectorSubsection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <div role="group" aria-labelledby={headingId} className="space-y-2">
      <h4 id={headingId} className="text-[11px] font-medium text-muted-foreground">
        {title}
      </h4>
      {children}
    </div>
  )
}

/** Count shown next to a group title. */
export function InspectorCount({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null
  return (
    <>
      <span
        aria-hidden="true"
        title={label}
        className="rounded-full bg-primary/15 px-1.5 font-mono text-[10px] leading-4 text-primary"
      >
        {count}
      </span>
      <span className="sr-only">{label}</span>
    </>
  )
}

/** Short text shown next to a collapsed group title (e.g. the access summary). */
export function InspectorSummary({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warning' }) {
  return (
    <span
      className={cn(
        'truncate text-[10px] font-normal',
        tone === 'warning' ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {children}
    </span>
  )
}

/** Dot shown next to a group title when the group holds configuration (e.g. linked code). */
export function InspectorDot({ label }: { label: string }) {
  return (
    <>
      <span aria-hidden="true" title={label} className="size-1.5 shrink-0 rounded-full bg-primary" />
      <span className="sr-only">{label}</span>
    </>
  )
}

/** Labelled on/off switch row of the inspector. */
export function InspectorToggle({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <Switch checked={value} onCheckedChange={onChange} aria-label={label} />
    </div>
  )
}

/** Fixed header above a tab's scroll area: what is being edited, plus its quick actions. */
export function InspectorHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/25 px-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-foreground" title={title}>
          {title}
        </p>
        {subtitle && <p className="truncate font-mono text-[9px] text-primary">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </div>
  )
}
