import * as React from 'react'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

export type CountBadgeTone = 'muted' | 'primary'

export interface CountBadgeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  value: React.ReactNode
  tone?: CountBadgeTone
  label?: string
  className?: string
}

export function CountBadge({ value, tone = 'muted', label, className, ...props }: CountBadgeProps) {
  const textClass = cn('shrink-0 text-2xs font-normal text-muted-foreground tabular-nums', className)
  void tone

  if (label) {
    return (
      <>
        <SimpleTooltip content={label}>
          <span aria-hidden="true" className={textClass} {...props}>
            ({value})
          </span>
        </SimpleTooltip>
        <span className="sr-only">{label}</span>
      </>
    )
  }

  return (
    <span className={textClass} {...props}>
      ({value})
    </span>
  )
}
