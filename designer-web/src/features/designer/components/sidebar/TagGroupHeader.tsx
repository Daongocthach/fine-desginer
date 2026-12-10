import type { CSSProperties, DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Database } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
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
  internal: boolean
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
  internal,
  first,
  pinned = false,
  tooltip,
  style,
  onToggle,
  onDragStart,
}: TagGroupHeaderProps) {
  const { t } = useTranslation()
  const Icon = internal ? Box : Database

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
        className="group/header flex h-8 w-full items-center justify-start gap-2 rounded-lg px-2 text-left hover:bg-accent/60"
      >
        <Icon className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
        <SimpleTooltip content={tooltip}>
          <span className="min-w-0 truncate text-sm font-semibold text-foreground">{name}</span>
        </SimpleTooltip>
        {protocol && (
          <Badge
            shape="soft"
            variant="secondary"
            data-group-protocol
            className="shrink-0 px-1.5 py-0 text-2xs leading-[18px] font-normal"
          >
            {protocol}
          </Badge>
        )}
        <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
          {count.toLocaleString()}
        </span>
        <SidebarCaret open={!collapsed} className="ml-auto" />
      </Button>
    </div>
  )
}
