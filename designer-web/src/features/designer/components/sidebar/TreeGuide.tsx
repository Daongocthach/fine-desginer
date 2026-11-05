import { cn } from '@/utils/cn'

/**
 * Tree connector of a sidebar list row: a vertical rail, a short horizontal line and a dot at the
 * junction. The row must be `relative` with `pl-4`; the rail sits on its left edge, so line the row
 * up under the group chevron. The last row's rail stops at its middle.
 */
export function TreeGuide({ isLast }: { isLast: boolean }) {
  return (
    <>
      <span aria-hidden="true" className={cn('absolute top-0 left-0 w-px bg-border', isLast ? 'h-1/2' : 'h-full')} />
      <span aria-hidden="true" className="absolute top-1/2 left-0 h-px w-3 bg-border" />
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-foreground/40"
      />
    </>
  )
}
