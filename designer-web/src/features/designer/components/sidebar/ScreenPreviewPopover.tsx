import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Popover, PopoverAnchor, PopoverContent } from '@/common/components/ui/popover'
import type { Screen } from '@/features/screens/types'
import { ScreenThumbnail } from './ScreenThumbnail'

/** Delay before the preview opens, so moving across the list does not flash popovers. */
const OPEN_DELAY_MS = 350

/**
 * Shows a thumbnail of a screen beside the end of its list row (after the row actions) while the row
 * is hovered or focused. Wraps the row's button and actions, so the preview anchors to the whole row.
 * The preview is non-interactive and only mounted while open, so it costs nothing at rest.
 */
export function ScreenPreviewPopover({ screen, children }: { screen: Screen; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  const clearTimer = () => window.clearTimeout(timerRef.current)
  const show = () => {
    clearTimer()
    timerRef.current = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS)
  }
  const hide = () => {
    clearTimer()
    setOpen(false)
  }

  useEffect(() => clearTimer, [])

  return (
    <Popover open={open} onOpenChange={(next) => (next ? show() : hide())}>
      <PopoverAnchor asChild>
        <span className="flex min-w-0 flex-1 items-center gap-1" onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}>
          {children}
        </span>
      </PopoverAnchor>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        className="pointer-events-none w-72 space-y-1.5 p-2"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <ScreenThumbnail screen={screen} />
        <div className="flex min-w-0 items-baseline justify-between gap-2 px-0.5">
          <span className="truncate text-xs font-medium text-foreground">{screen.name}</span>
          <span className="shrink-0 font-mono text-3xs text-muted-foreground">
            {screen.width}×{screen.height}
          </span>
        </div>
      </PopoverContent>
    </Popover>
  )
}
