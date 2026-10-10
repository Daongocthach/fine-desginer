import { createContext, useContext, useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Switch } from '@/common/components/ui/switch'
import { cn } from '@/utils/cn'
import { useInspectorSection } from '../hooks/useInspectorSections'

interface InspectorSectionProps {
  /** Key of the remembered open/closed state, e.g. `operation.data`. */
  id: string
  title: string
  ariaLabel?: string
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

/** Title of the group a section is rendered in; `null` at the top level of a tab. */
const InspectorGroupContext = createContext<string | null>(null)

/** Whether top-level groups render as separate cards (see `InspectorCardList`). */
const InspectorCardsContext = createContext(false)

/**
 * Grey surface of a sidebar tab on which each top-level group is a separate
 * white card (`bg-card`). In dark theme the surface is the darker page
 * background so the cards still stand out.
 */
export function InspectorCardList({ children }: { children: ReactNode }) {
  return (
    <InspectorCardsContext.Provider value={true}>
      <div className="min-h-full space-y-2 bg-muted p-2 dark:bg-background">{children}</div>
    </InspectorCardsContext.Provider>
  )
}

/**
 * Collapsible group of the right sidebar. Rendered inside another group it
 * becomes one of that group's blocks, so shared sections (Position, Fill…)
 * can be composed into the main groups without nested accordions. The header
 * is a disclosure button (`aria-expanded`/`aria-controls`); the content unmounts while closed, so
 * inputs that commit on blur commit before it closes (the click moves focus
 * to the header first).
 */
export function InspectorSection({
  id,
  title,
  ariaLabel,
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
  const parentGroupTitle = useContext(InspectorGroupContext)
  const asCards = useContext(InspectorCardsContext)
  const nested = level === 'nested'

  // A group inside another group is one of its blocks: a lighter, always-open
  // titled block instead of a second accordion (see `InspectorBlock`).
  if (!nested && parentGroupTitle !== null) {
    return (
      <InspectorBlock
        id={id}
        title={title === parentGroupTitle ? undefined : title}
        ariaLabel={ariaLabel ?? title}
        meta={meta}
        action={action}
      >
        {children}
      </InspectorBlock>
    )
  }

  const toggle = () => setOpen(!open)
  const card = !nested && asCards
  return (
    <section
      id={`inspector-section-${id}`}
      data-inspector-section={id}
      aria-labelledby={headingId}
      className={cn(
        nested
          ? 'rounded-lg border border-border/70 bg-muted/20'
          : card
            ? 'overflow-hidden rounded-xl border border-border/70 bg-card text-card-foreground shadow-xs'
            : 'border-b border-border last:border-b-0',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between transition-colors',
          nested
            ? 'h-7 rounded-lg px-2'
            : card
              ? cn('h-10 pr-2 hover:bg-muted/60 dark:hover:bg-muted/50', open && 'border-b border-border/60')
              : 'h-9 bg-muted/60 pr-2 hover:bg-muted dark:bg-muted/40 dark:hover:bg-muted/70',
        )}
      >
        <h3 id={headingId} className="m-0 h-full min-w-0 flex-1">
          <Button
            type="button"
            variant="ghost"
            aria-label={ariaLabel}
            aria-expanded={open}
            aria-controls={contentId}
            onClick={toggle}
            className={cn(
              'flex h-full w-full min-w-0 items-center justify-between gap-1.5 text-left text-foreground',
              nested ? 'font-semibold' : 'font-bold',
              'hover:bg-transparent hover:text-foreground active:scale-100',
              'focus-visible:ring-inset focus-visible:ring-offset-0',
              nested ? 'rounded-lg px-0 text-xs' : 'rounded-none py-0 pl-3 pr-1.5 text-xs tracking-normal',
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <ChevronRight
                size={14}
                aria-hidden="true"
                className={cn('shrink-0 text-muted-foreground transition-transform duration-150', open && 'rotate-90')}
              />
              {icon}
              <span className="truncate">{title}</span>
            </span>
            <span className="flex min-w-0 shrink items-center gap-1.5 font-normal">{meta}</span>
          </Button>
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
          </div>
        )}
      </div>
      {open && (
        <div id={contentId} className={cn(nested ? 'space-y-2.5 px-2 pb-2' : 'space-y-3 px-3.5 pb-4 pt-3')}>
          {nested ? (
            children
          ) : (
            <InspectorGroupContext.Provider value={title}>{children}</InspectorGroupContext.Provider>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Titled, always-open block of a group (e.g. "Position" inside "Layout").
 * Blocks are separated by a thin divider; the title is lighter than the group
 * header but stronger than field labels. Without a title (same as the group)
 * only the fields are shown.
 */
function InspectorBlock({
  id,
  title,
  ariaLabel,
  meta,
  action,
  children,
}: {
  id: string
  title?: string
  ariaLabel: string
  meta?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      id={`inspector-section-${id}`}
      data-inspector-section={id}
      aria-labelledby={title ? headingId : undefined}
      aria-label={title ? undefined : ariaLabel}
      className="space-y-2.5 border-t border-border/60 pt-3 first:border-t-0 first:pt-0"
    >
      {(title || action) && (
        <div className="flex min-h-6 items-center justify-between gap-2">
          {title ? (
            <h4
              id={headingId}
              className="m-0 flex min-w-0 items-center gap-1.5 text-[11px] font-bold tracking-wide text-foreground"
            >
              <span className="truncate">{title}</span>
              {meta}
            </h4>
          ) : (
            <span />
          )}
          {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** Titled block inside a group (not collapsible), e.g. Background or Border inside Appearance. */
export function InspectorSubsection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <div role="group" aria-labelledby={headingId} className="space-y-2">
      <h4 id={headingId} className="m-0 text-[11px] font-bold tracking-wide text-foreground">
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
      <span className="text-xs font-semibold text-foreground select-none">{label}</span>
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
