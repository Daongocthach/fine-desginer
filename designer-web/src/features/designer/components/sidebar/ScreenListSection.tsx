import type { ReactNode } from 'react'
import { Folder, FolderOpen } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { ScreenDragHandlers } from '../../hooks/useScreenDragDrop'
import { cn } from '@/utils/cn'
import { GroupChevron, GroupCount, GroupName } from './SidebarGroupLabel'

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
  /** Draws the tree rail under the header even when the section cannot be folded. */
  railed?: boolean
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
  railed = false,
  children,
}: ScreenListSectionProps) {
  const collapsible = Boolean(onToggleCollapsed)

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
          'group group/header relative flex h-8 items-center gap-1 rounded-md pl-1.5 pr-2 transition-colors',
          'hover:bg-accent/60',
          dropActive && 'bg-primary/10 ring-1 ring-primary/50',
        )}
      >
        {depth > 0 && <TreeElbow />}
        {collapsible ? (
          <SimpleTooltip content={collapsed ? expandLabel : collapseLabel}>
            <Button
              type="button"
              variant="ghost"
              className="h-6 min-w-0 flex-1 justify-start gap-1 px-0.5 text-2xs font-bold uppercase tracking-wide text-foreground hover:bg-transparent active:scale-100"
              onClick={onToggleCollapsed}
              aria-expanded={!collapsed}
            >
              {collapsed ? (
                <Folder size={14} aria-hidden="true" className="shrink-0" />
              ) : (
                <FolderOpen size={14} aria-hidden="true" className="shrink-0" />
              )}
              <GroupName>{title}</GroupName>
              <GroupChevron collapsed={collapsed} />
            </Button>
          </SimpleTooltip>
        ) : (
          <GroupName>{title}</GroupName>
        )}
        <GroupCount
          className="transition-opacity group-hover:opacity-0 group-focus-within:opacity-0"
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
        ) : collapsible || railed ? (
          // Groups draw a rail down their children; each child hangs from it with a TreeElbow.
          <div className="ml-4 space-y-0.5 border-l border-border pt-0.5 pl-3">{children}</div>
        ) : (
          children
        ))}
    </section>
  )
}
