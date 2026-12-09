import { CountBadge } from '@/common/components/ui/count-badge'
import { SidebarCaret } from '@/common/components/ui/sidebar-panel'
import { cn } from '@/utils/cn'

/** Solid caret of a collapsible sidebar group (Zalo style), after the name: down when open, right when folded. */
export function GroupChevron({ collapsed }: { collapsed: boolean }) {
  return (
    <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
      <SidebarCaret open={!collapsed} />
    </span>
  )
}

/** Group name of a sidebar list: bold, sentence case, like a Zalo panel section. */
export function GroupName({ children }: { children: string }) {
  return <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-foreground">{children}</span>
}

/** Count of a sidebar group, a muted number next to the name. */
export function GroupCount({ value, className }: { value: string | number; className?: string }) {
  return <CountBadge className={cn('font-normal normal-case text-muted-foreground', className)} value={value} />
}
