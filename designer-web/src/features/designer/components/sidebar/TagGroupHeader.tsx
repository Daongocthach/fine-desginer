import type { CSSProperties, DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SidebarCaret } from '@/common/components/ui/sidebar-panel'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

interface TagGroupHeaderProps {
  name: string
  /** Protocol label of the connection (e.g. Modbus TCP); none for internal variables. */
  protocol?: string
  count: number
  collapsed: boolean
  /** The first group has no divider above it. */
  first: boolean
  /** Copy pinned to the top of the list while scrolling: opaque, so rows slide under it. */
  pinned?: boolean
  /** Hover text: the name, plus the drag limit for large groups. */
  tooltip: string
  style: CSSProperties
  onToggle: () => void
  onDragStart?: (event: DragEvent<HTMLElement>) => void
}

/** Header of one source in the variable list (Zalo group style): icon, bold name, protocol, count and a solid caret on the right. */
export function TagGroupHeader({
  name,
  protocol,
  count,
  collapsed,
  first,
  pinned = false,
  tooltip,
  style,
  onToggle,
  onDragStart,
}: TagGroupHeaderProps) {
  const { t } = useTranslation()

  return (
    <div
      style={style}
      data-pinned-group={pinned || undefined}
      className={cn('flex items-end pb-1', !first && 'pt-2', pinned && 'bg-background')}
    >
      <Button
        type="button"
        variant="ghost"
        onClick={onToggle}
        draggable={Boolean(onDragStart)}
        onDragStart={onDragStart}
        aria-expanded={!collapsed}
        aria-label={t('designer.dataTab.connectionGroup', { name })}
        className="group/header flex h-8 w-full items-center justify-start gap-2 rounded-md bg-muted/60 px-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0"
      >
        <SidebarCaret open={!collapsed} />
        {/* The name keeps its room; the protocol gives way first in a narrow sidebar. */}
        <SimpleTooltip content={protocol ? `${tooltip} · ${protocol}` : tooltip}>
          <span className="max-w-[75%] shrink-0 truncate text-xs font-semibold tracking-wide text-foreground uppercase">
            {name}
          </span>
        </SimpleTooltip>
        {protocol && (
          <span data-group-protocol className="min-w-0 truncate text-2xs font-normal text-muted-foreground">
            {protocol}
          </span>
        )}
        <span className="ml-auto shrink-0 text-2xs font-normal text-muted-foreground tabular-nums">
          ({count.toLocaleString()})
        </span>
      </Button>
    </div>
  )
}
