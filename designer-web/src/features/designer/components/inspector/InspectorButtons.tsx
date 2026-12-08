import { forwardRef, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button, type ButtonProps } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

/**
 * The four buttons of the right sidebar (see STYLE_GUIDE.md, section Inspector).
 * Use these instead of `Button` with its own heights, so every group looks the
 * same: icon actions, "+ Add…" rows, secondary actions and the one primary action.
 */

type BaseProps = Omit<ButtonProps, 'size' | 'variant'>

/** Icons inside sidebar buttons are always 14px, whatever size the caller passes. */
const ICON_SIZE_CLASS = '[&_svg]:size-3.5'

export interface InspectorIconButtonProps extends BaseProps {
  /** Sits next to a field: as tall as the field (30px) so both line up. */
  field?: boolean
  /** `danger` turns red on hover (remove, delete). */
  tone?: 'default' | 'danger'
  /** `outline` for buttons that must read as a control on their own (pagination, open editor). */
  variant?: 'ghost' | 'outline'
}

/** 1. Icon action (remove, edit, ⋯, move, show/hide): 24px, quiet until hovered. */
export const InspectorIconButton = forwardRef<HTMLButtonElement, InspectorIconButtonProps>(
  ({ field = false, tone = 'default', variant = 'ghost', className, type = 'button', ...props }, ref) => (
    <Button
      ref={ref}
      type={type}
      variant={variant}
      size="icon-xs"
      className={cn(
        'shrink-0 rounded-md',
        field ? 'h-7.5 w-7' : 'size-6',
        variant === 'ghost' && 'text-muted-foreground hover:text-foreground',
        tone === 'danger' && 'hover:bg-destructive/10 hover:text-destructive',
        ICON_SIZE_CLASS,
        className,
      )}
      {...props}
    />
  ),
)
InspectorIconButton.displayName = 'InspectorIconButton'

export interface InspectorAddButtonProps extends BaseProps {
  /** Leading icon; a plus by default. */
  icon?: ReactNode
}

/** 2. "+ Add…" at the end of a list: outline, full width, 28px. */
export const InspectorAddButton = forwardRef<HTMLButtonElement, InspectorAddButtonProps>(
  ({ icon, className, children, type = 'button', ...props }, ref) => (
    <Button
      ref={ref}
      type={type}
      variant="outline"
      size="xs"
      className={cn('w-full gap-1.5 text-xs font-medium', ICON_SIZE_CLASS, className)}
      {...props}
    >
      {icon ?? <Plus aria-hidden="true" />}
      {children}
    </Button>
  ),
)
InspectorAddButton.displayName = 'InspectorAddButton'

export interface InspectorButtonProps extends BaseProps {
  /** 3. `secondary` (default): outline. 4. `primary`: filled, at most one per area. */
  tone?: 'secondary' | 'primary'
}

/** 3./4. Text button of the sidebar: 28px, 12px text, outline or primary. */
export const InspectorButton = forwardRef<HTMLButtonElement, InspectorButtonProps>(
  ({ tone = 'secondary', className, type = 'button', ...props }, ref) => (
    <Button
      ref={ref}
      type={type}
      variant={tone === 'primary' ? 'default' : 'outline'}
      size="xs"
      className={cn('gap-1.5 text-xs font-medium', ICON_SIZE_CLASS, className)}
      {...props}
    />
  ),
)
InspectorButton.displayName = 'InspectorButton'
