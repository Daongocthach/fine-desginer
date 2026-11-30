import * as React from 'react'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'

export type StatusBadgeTone = 'ok' | 'warn' | 'bad' | 'info' | 'paused' | 'muted'

export interface StatusBadgeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  tone: StatusBadgeTone
  label: React.ReactNode
  icon?: React.ReactNode
  loading?: boolean
  labelClassName?: string
  className?: string
}

const TONE_VARIANT: Record<StatusBadgeTone, NonNullable<BadgeProps['variant']>> = {
  ok: 'active',
  warn: 'warning',
  bad: 'destructive',
  info: 'info',
  paused: 'violet',
  muted: 'offline',
}

/** Status label: soft tinted, lightly rounded, no dot; an explicit `icon` or a loading spinner may lead the text. */
export function StatusBadge({
  tone,
  label,
  icon,
  loading = false,
  labelClassName,
  className,
  ...props
}: StatusBadgeProps) {
  const variant = TONE_VARIANT[tone]

  return (
    <Badge variant={variant} shape="soft" className={className} {...props}>
      {loading ? <Spinner className="size-3 shrink-0" /> : icon}
      <span className={cn('truncate', labelClassName)}>{label}</span>
    </Badge>
  )
}
