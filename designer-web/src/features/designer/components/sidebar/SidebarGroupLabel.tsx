import { ChevronDown } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Chevron of a collapsible sidebar group, turned right while collapsed. */
export function GroupChevron({ collapsed }: { collapsed: boolean }) {
  return (
    <ChevronDown
      className={cn(
        'size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-hover/header:text-foreground',
        collapsed && '-rotate-90',
      )}
      aria-hidden="true"
    />
  )
}

/** Small uppercase group name of a sidebar list. */
export function GroupName({ children }: { children: string }) {
  return (
    <span className="min-w-0 truncate text-2xs font-semibold tracking-wider text-muted-foreground uppercase transition-colors group-hover/header:text-foreground">
      {children}
    </span>
  )
}

/** Hairline filling the room between a group name and its count. */
export function GroupRule() {
  return <span aria-hidden="true" className="h-px min-w-3 flex-1 bg-gradient-to-r from-border to-transparent" />
}

/** Count of a sidebar group as a soft pill. */
export function GroupCount({ value, className }: { value: string | number; className?: string }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-full bg-muted px-1.5 py-px text-3xs leading-4 font-medium text-muted-foreground tabular-nums',
        className,
      )}
    >
      {value}
    </span>
  )
}
