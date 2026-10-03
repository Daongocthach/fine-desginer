import { useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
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
      className={cn(nested ? 'rounded-xl border border-border' : 'border-b border-border last:border-b-0')}
    >
      <h3 id={headingId} className="m-0">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
          className={cn(
            'w-full min-w-0 justify-between gap-2 text-left font-semibold active:scale-100',
            nested
              ? 'h-8 rounded-xl px-2.5 text-xs text-foreground hover:bg-muted/60'
              : 'h-10 rounded-none px-4 text-[11px] uppercase tracking-wide text-muted-foreground hover:bg-muted/50 hover:text-foreground',
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              size={13}
              aria-hidden="true"
              className={cn('shrink-0 transition-transform', open && 'rotate-90')}
            />
            {icon}
            <span className="truncate">{title}</span>
          </span>
          {meta && <span className="flex min-w-0 shrink items-center gap-1 normal-case tracking-normal">{meta}</span>}
        </Button>
      </h3>
      {open && (
        <div id={contentId} className={cn('space-y-3', nested ? 'px-2.5 pb-2.5' : 'px-4 pb-4 pt-1')}>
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
  subtitle: string
  actions?: ReactNode
}) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold" title={title}>
          {title}
        </p>
        <p className="truncate font-mono text-[10px] text-primary">{subtitle}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </div>
  )
}
