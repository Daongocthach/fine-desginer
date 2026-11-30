import type { ComponentProps, ReactNode } from 'react'

import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

type PaletteItemTileProps = Omit<ComponentProps<typeof Button>, 'children'> & {
  preview: ReactNode
  label: string
}

/** Card-style palette entry: preview on top, label below, laid out in a two-column grid. */
export function PaletteItemTile({ preview, label, className, ...buttonProps }: PaletteItemTileProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      role="treeitem"
      className={cn(
        'group/tile h-16 w-full touch-pan-y cursor-grab flex-col items-center justify-center gap-1.5 rounded-lg border-0 bg-muted px-1.5 py-2 font-normal shadow-none',
        'hover:bg-accent active:scale-100 active:cursor-grabbing',
        'disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...buttonProps}
    >
      <span className="pointer-events-none flex h-5 max-w-full items-center justify-center overflow-hidden text-foreground">
        {preview}
      </span>
      <span className="pointer-events-none w-full truncate text-center text-xs font-medium leading-tight text-foreground">
        {label}
      </span>
    </Button>
  )
}
