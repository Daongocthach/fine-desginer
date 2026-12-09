import { createContext, useContext, useId, type ReactNode } from 'react'
import { Triangle } from 'lucide-react'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useInspectorSection } from '../hooks/useInspectorSections'
import { INSPECTOR_BLOCK_TITLE_CLASS, INSPECTOR_SECTION_TITLE_CLASS } from './inspector/inspector-styles'

interface InspectorSectionProps {
  /** Key of the remembered open/closed state, e.g. `operation.data`. */
  id: string
  title: string
  emphasis?: boolean
  ariaLabel?: string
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

/** Grey band between the full-width sections of a sidebar tab (page ground under white blocks). */
export const INSPECTOR_SURFACE_CLASS = 'flex min-h-full flex-col gap-2 bg-page'

/**
 * Surface of a sidebar tab. Set `flat` for full-width white sections separated
 * by a grey band (`INSPECTOR_SURFACE_CLASS`); without it each top-level group is
 * a rounded card on a grey surface.
 */
export function InspectorCardList({ children, flat = false }: { children: ReactNode; flat?: boolean }) {
  return (
    <InspectorCardsContext.Provider value={!flat}>
      <div className={flat ? INSPECTOR_SURFACE_CLASS : 'min-h-full space-y-2 bg-muted p-2 dark:bg-background'}>
        {children}
      </div>
    </InspectorCardsContext.Provider>
  )
}

/**
 * Collapsible group of the right sidebar. Rendered inside another group it
 * becomes one of that group's blocks, so shared sections (Position, Fill…)
 * can be composed into the main groups without nested accordions. The header
 * is a Collapsible trigger (`aria-expanded`/`aria-controls`); the content unmounts while closed, so
 * inputs that commit on blur commit before it closes (the click moves focus
 * to the header first).
 */
export function InspectorSection({
  id,
  title,
  ariaLabel,
  emphasis = false,
  meta,
  action,
  defaultOpen = true,
  level = 'group',
  children,
}: InspectorSectionProps) {
  const [open, setOpen] = useInspectorSection(id, defaultOpen)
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

  const card = !nested && asCards
  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <section
        id={`inspector-section-${id}`}
        data-inspector-section={id}
        aria-labelledby={headingId}
        className={cn(
          nested
            ? asCards
              ? 'rounded-lg border border-border/70 bg-card'
              : 'border-t border-border/60 pt-2'
            : card
              ? 'overflow-hidden rounded-lg border border-border bg-card text-card-foreground'
              : 'bg-card text-card-foreground dark:bg-muted',
        )}
      >
        <div
          className={cn(
            'flex items-center justify-between transition-colors',
            nested
              ? 'h-7 rounded-lg px-2'
              : card
                ? cn('h-9 pr-1.5 hover:bg-accent/60 dark:hover:bg-accent/50', open && 'border-b border-border/60')
                : 'h-11 pr-1.5',
          )}
        >
          <h3 id={headingId} className="m-0 h-full min-w-0 flex-1">
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={ariaLabel}
                className={cn(
                  'flex h-full w-full min-w-0 items-center justify-between gap-1.5 text-left text-foreground',
                  nested ? 'font-semibold' : INSPECTOR_SECTION_TITLE_CLASS,
                  'hover:bg-transparent hover:text-foreground active:scale-100',
                  'focus-visible:ring-inset focus-visible:ring-offset-0',
                  nested ? 'px-0 text-xs' : 'rounded-none py-0 pl-3 pr-1.5 tracking-normal',
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className={cn('truncate', emphasis && 'font-bold text-primary')}>{title}</span>
                </span>
                <span className="flex min-w-0 shrink items-center gap-1.5 font-normal">
                  {meta}
                  <SectionCaret open={open} />
                </span>
              </Button>
            </CollapsibleTrigger>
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
        <CollapsibleContent className={cn(nested ? 'space-y-2 px-2 pb-2' : 'space-y-2.5 px-3 pb-3 pt-1')}>
          {nested ? (
            children
          ) : (
            <InspectorGroupContext.Provider value={title}>{children}</InspectorGroupContext.Provider>
          )}
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}

/**
 * Main section of the widget inspector (`WidgetInspectorStyle`) and the screen
 * panel: a full-width white block with a bold title and a caret that folds it,
 * open by default. Shared sections passed as children render as its titled
 * blocks, as inside a collapsible group. With `hideTitle` it has no header and
 * stays open.
 */
export function InspectorFlatSection({
  id,
  title,
  hideTitle = false,
  children,
}: {
  id?: string
  title: string
  /** Keeps the title for screen readers only, when the first field already names the section. */
  hideTitle?: boolean
  children: ReactNode
}) {
  const headingId = useId()
  const [open, setOpen] = useInspectorSection(id ?? `flat.${title}`, true)
  const body = (
    <div className="space-y-3">
      <InspectorGroupContext.Provider value={title}>{children}</InspectorGroupContext.Provider>
    </div>
  )
  if (hideTitle) {
    return (
      <section
        id={id ? `inspector-section-${id}` : undefined}
        data-inspector-section={id}
        aria-labelledby={headingId}
        className="widget-inspector-section"
      >
        <h3 id={headingId} className="sr-only">
          {title}
        </h3>
        {body}
      </section>
    )
  }
  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <section
        id={id ? `inspector-section-${id}` : undefined}
        data-inspector-section={id}
        aria-labelledby={headingId}
        className="widget-inspector-section"
      >
        <h3 id={headingId} className="widget-inspector-section-title">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className={cn(
                'flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md px-0 text-left',
                INSPECTOR_SECTION_TITLE_CLASS,
                'hover:bg-transparent hover:text-foreground active:scale-100',
                'focus-visible:ring-inset focus-visible:ring-offset-0',
              )}
            >
              <span className="truncate">{title}</span>
              <SectionCaret open={open} />
            </Button>
          </CollapsibleTrigger>
        </h3>
        <CollapsibleContent>{body}</CollapsibleContent>
      </section>
    </Collapsible>
  )
}

/** Solid triangle on the right of a section title: down when open, right when folded. */
function SectionCaret({ open }: { open: boolean }) {
  return (
    <Triangle
      aria-hidden="true"
      className={cn(
        'size-2.5 shrink-0 fill-current text-muted-foreground transition-transform duration-150',
        open ? 'rotate-180' : 'rotate-90',
      )}
    />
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
            <h4 id={headingId} className={cn(INSPECTOR_BLOCK_TITLE_CLASS, 'flex min-w-0 items-center gap-1.5')}>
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
      <h4 id={headingId} className={INSPECTOR_BLOCK_TITLE_CLASS}>
        {title}
      </h4>
      {children}
    </div>
  )
}

/** Count shown next to a group title. */
export function InspectorCount({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null
  return <CountBadge value={count} tone="primary" label={label} className="font-mono" />
}

/** Short text shown next to a collapsed group title (e.g. the access summary). */
export function InspectorSummary({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warning' }) {
  return (
    <span
      className={cn('truncate text-3xs font-normal', tone === 'warning' ? 'text-destructive' : 'text-muted-foreground')}
    >
      {children}
    </span>
  )
}

/** Dot shown next to a group title when the group holds configuration (e.g. linked code). */
export function InspectorDot({ label }: { label: string }) {
  return (
    <>
      <SimpleTooltip content={label}>
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-primary" />
      </SimpleTooltip>
      <span className="sr-only">{label}</span>
    </>
  )
}

/** Labelled on/off switch row of the inspector (same control as `ToggleControl`). */
export { ToggleControl as InspectorToggle } from './inspector/InspectorControls'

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
    <div className="flex min-h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2.5">
      <div className="min-w-0">
        <SimpleTooltip content={title}>
          <p className={cn('truncate', INSPECTOR_SECTION_TITLE_CLASS)}>{title}</p>
        </SimpleTooltip>
        {subtitle && <p className="truncate text-2xs text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </div>
  )
}
