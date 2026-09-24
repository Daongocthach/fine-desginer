import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const labelVariants = cva('leading-none select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70', {
  variants: {
    variant: {
      default: 'text-sm font-medium text-foreground',
      muted: 'text-xs font-semibold uppercase tracking-wider text-muted-foreground',
      small: 'text-xs font-medium text-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement>, VariantProps<typeof labelVariants> {
  required?: boolean
}

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, variant, required, children, ...props }, ref) => {
    return (
      <label ref={ref} className={cn(labelVariants({ variant }), className)} {...props}>
        {children}
        {required && (
          <span className="ml-1 text-destructive font-bold" aria-hidden="true">
            *
          </span>
        )}
      </label>
    )
  },
)

Label.displayName = 'Label'

export { Label }
