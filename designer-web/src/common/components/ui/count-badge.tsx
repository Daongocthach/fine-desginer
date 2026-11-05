import * as React from 'react'
import { Badge } from '@/common/components/ui/badge'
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
  const variant = tone === 'primary' ? 'primary' : 'offline'

  if (label) {
    return (
      <>
        <SimpleTooltip content={label}>
          <Badge aria-hidden="true" variant={variant} className={cn('tabular-nums', className)} {...props}>
            {value}
          </Badge>
        </SimpleTooltip>
        <span className="sr-only">{label}</span>
      </>
    )
  }

  return (
    <Badge variant={variant} className={cn('tabular-nums', className)} {...props}>
      {value}
    </Badge>
  )
}
