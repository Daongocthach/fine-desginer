import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const NEUTRAL = 'border-muted-foreground/25 bg-transparent text-muted-foreground dark:border-muted-foreground/30'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 border font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 select-none',
  {
    variants: {
      // One look everywhere: soft tinted fill + matching border + coloured text.
      variant: {
        default: 'border-primary/25 bg-primary/10 text-primary dark:border-primary/30 dark:bg-primary/15',
        primary: 'border-primary/25 bg-primary/10 text-primary dark:border-primary/30 dark:bg-primary/15',
        secondary: NEUTRAL,
        outline: NEUTRAL,
        offline: NEUTRAL,
        archived: 'border-muted-foreground/20 bg-transparent text-muted-foreground/80',
        destructive:
          'border-destructive/25 bg-destructive/10 text-destructive dark:border-destructive/30 dark:bg-destructive/15',
        active: 'border-badge-ok/25 bg-badge-ok-bg text-badge-ok',
        violet: 'border-badge-violet/25 bg-badge-violet-bg text-badge-violet',
        warning: 'border-warning/25 bg-warning/10 text-warning dark:border-warning/30 dark:bg-warning/15',
        info: 'border-info/25 bg-info/10 text-info dark:border-info/30 dark:bg-info/15',
      },
      // `soft` is the status shape (running, connected, active, release state...): soft fill, no outline,
      // lightly rounded corners — the same look as the user role/status labels.
      shape: {
        default: 'rounded-lg',
        soft: 'rounded-md border-transparent dark:border-transparent',
      },
      size: {
        default: 'px-2.5 py-0.5 text-xs',
        md: 'px-2.5 py-0.5 text-xs',
        sm: 'px-2.5 py-0.5 text-xs',
        lg: 'px-2.5 py-0.5 text-xs',
      },
    },
    // Neutral statuses (stopped, unknown...) still need a fill once the outline is gone.
    compoundVariants: [
      { shape: 'soft', className: 'px-2 whitespace-nowrap' },
      {
        shape: 'soft',
        variant: ['offline', 'secondary', 'outline'],
        className: 'bg-badge-neutral-bg text-badge-neutral',
      },
      { shape: 'soft', variant: 'archived', className: 'bg-badge-neutral-bg/60' },
    ],
    defaultVariants: {
      variant: 'default',
      shape: 'default',
      size: 'default',
    },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, shape, size, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant, shape, size }), className)} {...props} />
}

export { Badge }
