import { Loader2, type LucideProps } from 'lucide-react'
import { cn } from '@/utils/cn'

/**
 * Loading indicator (shadcn/ui "spinner"). Pass `size` / className like any lucide icon.
 * Decorative unless an `aria-label` (translated) is given, then announced as a status.
 */
function Spinner({ className, ...props }: LucideProps) {
  const labelled = Boolean(props['aria-label'])
  return (
    <Loader2
      role={labelled ? 'status' : undefined}
      aria-hidden={labelled ? undefined : true}
      data-slot="spinner"
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  )
}

export { Spinner }
