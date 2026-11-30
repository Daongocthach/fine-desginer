import type { ComponentProps, ReactNode } from 'react'

import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

type PaletteItemTileProps = Omit<ComponentProps<typeof Button>, 'children'> & {
  preview: ReactNode
  label: string
}

/** Card-style palette entry: preview on top, label below, laid out in a compact auto-fill grid. */
export function PaletteItemTile({ preview, label, className, ...buttonProps }: PaletteItemTileProps) {
  return (
    <Button
      type="button"
      variant="outline"
      role="treeitem"
      className={cn(
        'group/tile h-12 w-full touch-pan-y cursor-grab flex-col items-center justify-center gap-1 rounded-md border-input bg-card px-1 py-1.5 font-normal shadow-xs',
        'hover:border-primary/60 hover:bg-primary/5 active:scale-100 active:cursor-grabbing',
        'disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...buttonProps}
    >
      <span className="pointer-events-none flex h-4 max-w-full items-center justify-center overflow-hidden text-foreground transition-colors group-hover/tile:text-primary">
        {preview}
      </span>
      <span className="pointer-events-none w-full truncate text-center text-2xs font-medium leading-tight text-foreground transition-colors group-hover/tile:text-primary">
        {label}
      </span>
    </Button>
  )
}
