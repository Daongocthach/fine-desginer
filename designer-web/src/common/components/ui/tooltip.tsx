import * as React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '@/utils/cn'

/** Shared delay for every tooltip; `Tooltip` mounts its own provider, so no app-level wrapper is needed. */
const TOOLTIP_DELAY_MS = 300

function TooltipProvider({ delayDuration = TOOLTIP_DELAY_MS, ...props }: TooltipPrimitive.TooltipProviderProps) {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />
}

function Tooltip(props: TooltipPrimitive.TooltipProps) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root {...props} />
    </TooltipProvider>
  )
}

const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-[100] max-w-xs rounded-md border border-border bg-tooltip px-2 py-1 text-xs text-tooltip-foreground shadow-lg animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export interface SimpleTooltipProps {
  /** Tooltip text; empty renders the child alone. */
  content: React.ReactNode
  /** One focusable element (Button, link…); it becomes the trigger via `asChild`. */
  children: React.ReactElement
  side?: TooltipPrimitive.TooltipContentProps['side']
  align?: TooltipPrimitive.TooltipContentProps['align']
  className?: string
}

/** Shorthand for the common "hint on a control" case, replacing the native `title` attribute. */
function SimpleTooltip({ content, children, side, align, className }: SimpleTooltipProps) {
  if (content === undefined || content === null || content === '' || content === false) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align} className={className}>
        {content}
      </TooltipContent>
    </Tooltip>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, SimpleTooltip }
