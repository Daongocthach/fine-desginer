import * as React from 'react'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'

export type StatusBadgeTone = 'ok' | 'warn' | 'bad' | 'info' | 'muted'

export interface StatusBadgeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  tone: StatusBadgeTone
  label: React.ReactNode
  pulse?: boolean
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
  muted: 'offline',
}

const TONE_DOT: Record<StatusBadgeTone, string> = {
  ok: 'bg-success',
  warn: 'bg-warning',
  bad: 'bg-destructive',
  info: 'bg-info',
  muted: 'bg-muted-foreground',
}

export function StatusBadge({
  tone,
  label,
  pulse = false,
  icon,
  loading = false,
  labelClassName,
  className,
  ...props
}: StatusBadgeProps) {
  const variant = TONE_VARIANT[tone]

  return (
    <Badge variant={variant} shape="pill" className={className} {...props}>
      {loading ? (
        <Spinner className="size-3 shrink-0" />
      ) : icon ? (
        icon
      ) : (
        <span
          aria-hidden="true"
          className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[tone], pulse && 'animate-pulse')}
        />
      )}
      <span className={cn('truncate', labelClassName)}>{label}</span>
    </Badge>
  )
}
