import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground shadow',
        secondary: 'border-slate-700/80 bg-slate-800 text-slate-300',
        destructive: 'border-rose-700/50 bg-rose-950/60 text-rose-300',
        outline: 'border-slate-700 text-slate-300',
        active: 'border-emerald-500/30 bg-[#06291e] text-[#10b981]',
        warning: 'border-amber-500/30 bg-[#2c2006] text-[#f59e0b]',
        offline: 'border-rose-500/30 bg-[#2f1115] text-[#f43f5e]',
        archived: 'border-slate-500/30 bg-[#1c2433] text-[#94a3b8]',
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
