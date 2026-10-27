import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 border font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 select-none',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground shadow-xs',
        secondary: 'border-border/60 bg-secondary/80 text-secondary-foreground',
        destructive:
          'border-destructive/25 bg-destructive/10 text-destructive dark:border-destructive/30 dark:bg-destructive/15',
        outline: 'border-border text-foreground',
        active: 'border-success/25 bg-success/10 text-success dark:border-success/30 dark:bg-success/15',
        warning: 'border-warning/25 bg-warning/10 text-warning dark:border-warning/30 dark:bg-warning/15',
        info: 'border-info/25 bg-info/10 text-info dark:border-info/30 dark:bg-info/15',
        offline:
          'border-muted-foreground/25 bg-muted-foreground/10 text-muted-foreground dark:border-muted-foreground/30 dark:bg-muted-foreground/15',
        archived: 'border-muted-foreground/20 bg-muted text-muted-foreground/80',
      },
      shape: {
        default: 'rounded-lg',
        pill: 'rounded-full',
      },
      size: {
        default: 'px-2 py-0.5 text-xs',
        md: 'px-2 py-0.5 text-xs',
        sm: 'px-1.5 py-0 text-3xs',
        lg: 'px-2.5 py-1 text-xs',
      },
    },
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
