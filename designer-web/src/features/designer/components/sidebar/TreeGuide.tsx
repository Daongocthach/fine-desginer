import { cn } from '@/utils/cn'

/**
 * Rail of a sidebar list row: one hairline on the row's left edge that lights up in the primary
 * colour while the row (`group/row`) is hovered or focused. The row must be `relative` with `pl-4`;
 * line it up under the group chevron. The last row's rail stops at its middle.
 */
export function TreeGuide({ isLast }: { isLast: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute top-0 left-0 w-px rounded-full bg-border transition-colors',
        'group-hover/row:bg-primary/70 group-focus-within/row:bg-primary/70',
        isLast ? 'h-[calc(50%+6px)]' : 'h-full',
      )}
    />
  )
}
