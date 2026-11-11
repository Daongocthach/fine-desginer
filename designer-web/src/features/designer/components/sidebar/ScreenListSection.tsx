import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, Folder } from 'lucide-react'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { ScreenDragHandlers } from '../../hooks/useScreenDragDrop'
import { cn } from '@/utils/cn'

export interface ScreenListSectionProps {
  title: string
  count: number
  /** Nesting level: a group nested in a group hangs from its parent's rail. */
  depth?: number
  /** Present when the section can be folded (groups); absent for the ungrouped root. */
  collapsed?: boolean
  onToggleCollapsed?: () => void
  collapseLabel?: string
  expandLabel?: string
  headerActions?: ReactNode
  /** Drop target of the header (and of the empty body): a screen or group dropped there is appended. */
  dropHandlers?: ScreenDragHandlers
  dropActive?: boolean
  /** Drag source of the header: the group itself. */
  dragHandlers?: ScreenDragHandlers
  /** Drop strip above the header: a group dropped there is placed before this one. */
  beforeDropHandlers?: ScreenDragHandlers
  beforeDropActive?: boolean
  /** Nothing inside yet: shows `emptyText` as a drop zone. */
  empty?: boolean
  emptyText: string
  children?: ReactNode
}

/** Short branch from a tree rail to a row: the connector of a child group or screen. */
export function TreeElbow() {
  return <span aria-hidden="true" className="pointer-events-none absolute top-1/2 -left-[13px] h-px w-3 bg-border" />
}

/** A titled block of the list: a group (may hold child groups and screens) or the ungrouped root. */
export function ScreenListSection({
  title,
  count,
  depth = 0,
  collapsed = false,
  onToggleCollapsed,
  collapseLabel,
  expandLabel,
  headerActions,
  dropHandlers,
  dropActive = false,
  dragHandlers,
  beforeDropHandlers,
  beforeDropActive = false,
  empty = false,
  emptyText,
  children,
}: ScreenListSectionProps) {
  const collapsible = Boolean(onToggleCollapsed)
  const ToggleIcon = collapsed ? ChevronRight : ChevronDown

  return (
    <section className="relative space-y-1">
      {beforeDropHandlers && (
        <div {...beforeDropHandlers} className="absolute inset-x-0 -top-1 z-10 h-2">
          {beforeDropActive && <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded bg-primary" />}
        </div>
      )}
      <div
        {...dragHandlers}
        {...dropHandlers}
        className={cn(
          'group relative flex h-8 items-center gap-1.5 rounded-md pl-1.5 pr-2 text-xs font-semibold text-foreground transition-colors',
          collapsible ? 'bg-muted/60 hover:bg-accent/70' : 'hover:bg-accent/60',
          dropActive && 'bg-primary/10 ring-1 ring-primary/50',
        )}
      >
        {depth > 0 && <TreeElbow />}
        {collapsible && (
          <SimpleTooltip content={collapsed ? expandLabel : collapseLabel}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-5 w-5 shrink-0"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? expandLabel : collapseLabel}
              aria-expanded={!collapsed}
            >
              <ToggleIcon size={13} />
            </Button>
          </SimpleTooltip>
        )}
        {collapsible && <Folder size={15} className="shrink-0 text-foreground" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <CountBadge
          className="shrink-0 rounded-full bg-background px-1.5 py-px transition-opacity group-hover:opacity-0 group-focus-within:opacity-0"
          value={count}
        />
        {headerActions && (
          <div className="absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-md bg-card/95 pl-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            {headerActions}
          </div>
        )}
      </div>
      {!collapsed &&
        (empty ? (
          <div
            {...dropHandlers}
            className={cn(
              'rounded-md border border-dashed border-border px-3 py-3 text-center text-2xs text-muted-foreground',
              dropActive && 'border-primary/60 bg-primary/5',
            )}
          >
            {emptyText}
          </div>
        ) : collapsible ? (
          // Groups draw a rail down their children; each child hangs from it with a TreeElbow.
          <div className="ml-4 space-y-0.5 border-l border-border pt-0.5 pl-3">{children}</div>
        ) : (
          children
        ))}
    </section>
  )
}
