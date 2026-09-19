import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground shadow',
        secondary:
          'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-300',
        destructive:
          'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-700/50 dark:bg-rose-950/60 dark:text-rose-300',
        outline: 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300',
        active:
          'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-[#06291e] dark:text-[#10b981]',
        warning:
          'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-[#2c2006] dark:text-[#f59e0b]',
        offline:
          'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-[#2f1115] dark:text-[#f43f5e]',
        archived:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-500/30 dark:bg-[#1c2433] dark:text-[#94a3b8]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge }
