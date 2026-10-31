import * as React from 'react'
import { cn } from '@/utils/cn'

/** Keyboard key cap (shadcn/ui). */
function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'pointer-events-none inline-flex h-5 min-w-5 select-none items-center justify-center gap-1 rounded-md border border-border bg-muted px-1 font-sans text-3xs font-medium text-muted-foreground [&_svg]:size-3',
        className,
      )}
      {...props}
    />
  )
}

function KbdGroup({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return <kbd data-slot="kbd-group" className={cn('inline-flex items-center gap-1', className)} {...props} />
}

export { Kbd, KbdGroup }
