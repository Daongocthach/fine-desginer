import type { CSSProperties, DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Database, FolderClosed, FolderOpen } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

interface TagGroupHeaderProps {
  name: string
  count: number
  collapsed: boolean
  internal: boolean
  /** The first group has no divider above it. */
  first: boolean
  /** Hover text: the name, plus the drag limit for large groups. */
  tooltip: string
  style: CSSProperties
  onToggle: () => void
  onDragStart?: (event: DragEvent<HTMLElement>) => void
}

/** Header of one source in the variable list: icon, uppercase name, `(count)` and a chevron on the right. */
export function TagGroupHeader({
  name,
  count,
  collapsed,
  internal,
  first,
  tooltip,
  style,
  onToggle,
  onDragStart,
}: TagGroupHeaderProps) {
  const { t } = useTranslation()
  const Icon = internal ? (collapsed ? FolderClosed : FolderOpen) : Database
  const Chevron = collapsed ? ChevronRight : ChevronDown

  return (
    <div style={style} className={cn('flex items-end pb-1', !first && 'border-t border-border/70')}>
      <Button
        type="button"
        variant="ghost"
        onClick={onToggle}
        draggable={Boolean(onDragStart)}
        onDragStart={onDragStart}
        aria-expanded={!collapsed}
        aria-label={t('designer.dataTab.connectionGroup', { name })}
        className="group/header flex h-8 w-full items-center justify-start gap-2 rounded-md px-1.5 text-left hover:bg-accent/50"
      >
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <SimpleTooltip content={tooltip}>
          <span className="min-w-0 truncate text-xs font-bold uppercase tracking-wide text-foreground">{name}</span>
        </SimpleTooltip>
        <span className="shrink-0 text-2xs font-normal text-muted-foreground tabular-nums">
          ({count.toLocaleString()})
        </span>
        <Chevron className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </div>
  )
}
