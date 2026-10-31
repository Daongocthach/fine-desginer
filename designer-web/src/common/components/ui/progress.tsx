import * as React from 'react'
import { cn } from '@/utils/cn'

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 0–100; omitted shows an indeterminate bar. */
  value?: number | null
  indicatorClassName?: string
}

/** Progress bar (shadcn/ui API, no Radix dependency). */
const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, indicatorClassName, value, ...props }, ref) => {
    const clamped = value === undefined || value === null ? null : Math.min(100, Math.max(0, value))
    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped ?? undefined}
        data-slot="progress"
        className={cn('relative h-2 w-full overflow-hidden rounded-full bg-muted', className)}
        {...props}
      >
        <div
          className={cn(
            'h-full bg-primary transition-[width] duration-300',
            clamped === null && 'w-1/3 animate-pulse',
            indicatorClassName,
          )}
          style={clamped === null ? undefined : { width: `${clamped}%` }}
        />
      </div>
    )
  },
)
Progress.displayName = 'Progress'

export { Progress }
