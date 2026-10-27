import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

const chipVariants = cva(
  'inline-flex items-center gap-1.5 border font-medium transition-all duration-150 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'border-border/80 bg-secondary/80 text-secondary-foreground hover:bg-secondary hover:border-border shadow-xs',
        primary: 'border-primary/20 bg-primary/10 text-primary hover:bg-primary/20 hover:border-primary/40',
        outline:
          'border-border/80 bg-background/80 text-foreground hover:bg-accent hover:text-accent-foreground shadow-xs',
        secondary: 'border-transparent bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground',
        success: 'border-success/25 bg-success/10 text-success hover:bg-success/20',
        warning: 'border-warning/25 bg-warning/10 text-warning hover:bg-warning/20',
        destructive: 'border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/20',
      },
      size: {
        default: 'h-7 rounded-lg px-2.5 text-xs',
        md: 'h-7 rounded-lg px-2.5 text-xs',
        sm: 'h-6 rounded-lg px-2 text-2xs',
        lg: 'h-8 rounded-xl px-3 text-sm',
      },
      selected: {
        true: 'ring-1 ring-primary border-primary bg-primary/15 text-primary shadow-xs font-semibold',
      },
      pill: {
        true: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ChipProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'>, VariantProps<typeof chipVariants> {
  icon?: React.ReactNode
  onRemove?: (event: React.MouseEvent<HTMLButtonElement>) => void
  /** Accessible name of the remove button; defaults to the translated "Delete". */
  removeAriaLabel?: string
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void
  disabled?: boolean
}

const Chip = React.forwardRef<HTMLDivElement, ChipProps>(
  (
    {
      className,
      variant,
      size,
      selected,
      pill,
      icon,
      onRemove,
      removeAriaLabel,
      onClick,
      disabled = false,
      children,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation()
    return (
      <div
        ref={ref}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick && !disabled ? 0 : undefined}
        aria-disabled={disabled}
        onClick={disabled ? undefined : onClick}
        onKeyDown={(e) => {
          if (!disabled && onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            onClick(e as unknown as React.MouseEvent<HTMLDivElement>)
          }
        }}
        className={cn(
          chipVariants({ variant, size, selected, pill }),
          !onClick && !onRemove && 'cursor-default active:scale-100',
          disabled && 'pointer-events-none opacity-50 cursor-not-allowed',
          className,
        )}
        {...props}
      >
        {icon && <span className="shrink-0 -ml-0.5">{icon}</span>}
        <span className="truncate">{children}</span>
        {onRemove && (
          <button
            type="button"
            disabled={disabled}
            aria-label={removeAriaLabel ?? t('common.delete')}
            onClick={(e) => {
              e.stopPropagation()
              onRemove(e)
            }}
            className="-mr-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full opacity-60 transition-opacity hover:opacity-100 hover:bg-foreground/10"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    )
  },
)

Chip.displayName = 'Chip'

export { Chip }
