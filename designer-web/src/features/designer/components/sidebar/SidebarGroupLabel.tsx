import { ChevronDown, ChevronRight } from 'lucide-react'
import { CountBadge } from '@/common/components/ui/count-badge'
import { cn } from '@/utils/cn'

/**
 * Chevron of a collapsible sidebar group, placed after the name like the widget palette:
 * shown on hover of the `group/header` row, and always while collapsed.
 */
export function GroupChevron({ collapsed }: { collapsed: boolean }) {
  const Icon = collapsed ? ChevronRight : ChevronDown
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-4 shrink-0 items-center justify-center text-foreground opacity-0 transition-opacity group-hover/header:opacity-100 group-focus-visible/header:opacity-100',
        collapsed && 'opacity-100',
      )}
    >
      <Icon size={12} />
    </span>
  )
}

/** Group name of a sidebar list, styled like the widget palette's category headers: bold uppercase in the foreground colour. */
export function GroupName({ children }: { children: string }) {
  return (
    <span className="min-w-0 flex-1 truncate text-left text-2xs font-bold uppercase tracking-wide text-foreground">
      {children}
    </span>
  )
}

/** Count of a sidebar group, `(n)` bold in the foreground colour like the widget palette. */
export function GroupCount({ value, className }: { value: string | number; className?: string }) {
  return <CountBadge className={cn('font-bold normal-case text-foreground', className)} value={value} />
}
