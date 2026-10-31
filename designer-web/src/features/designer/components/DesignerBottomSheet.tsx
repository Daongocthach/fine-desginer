import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** Drag on the handle (px) that counts as a swipe rather than a tap. */
const SWIPE_THRESHOLD = 40
/** Movement (px) below which a press on the handle is still a tap. */
const TAP_SLOP = 6

/**
 * Phone panel that slides up over the lower part of the canvas. It stays
 * mounted while closed (only hidden), like the desktop sidebars, so tabs and
 * open inspector groups survive closing it. Not modal: the canvas above stays
 * usable, so tapping another widget re-targets the open inspector.
 * Two heights: half (canvas still visible) and expanded; tap or swipe the handle
 * to switch, swipe down from half to close.
 */
export function DesignerBottomSheet({
  open,
  expanded,
  onExpandedChange,
  onClose,
  label,
  toolbar,
  className,
  children,
}: {
  open: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onClose: () => void
  /** Accessible name of the sheet. */
  label: string
  /** Controls shown in a row under the handle. */
  toolbar?: ReactNode
  className?: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const dragRef = useRef<{ pointerId: number; startY: number; moved: boolean } | null>(null)
  const draggedRef = useRef(false)

  const finishDrag = (offset: number) => {
    dragRef.current = null
    setDragOffset(null)
    if (offset <= -SWIPE_THRESHOLD) onExpandedChange(true)
    else if (offset >= SWIPE_THRESHOLD) {
      if (expanded) onExpandedChange(false)
      else onClose()
    }
  }

  return (
    <section
      aria-label={label}
      className={cn(
        'absolute inset-x-0 bottom-0 z-50 flex flex-col overflow-hidden rounded-t-2xl border-t border-border bg-background shadow-[0_-8px_24px_rgb(0_0_0/0.18)]',
        dragOffset === null && 'transition-[height] duration-200 ease-out',
        !open && 'hidden',
        className,
      )}
      // Height follows the finger while the handle is dragged (up grows the sheet).
      style={{ height: `calc(${expanded ? '100% - 2.5rem' : '45%'} - ${dragOffset ?? 0}px)` }}
    >
      <div className={cn('flex shrink-0 items-center gap-1 px-1.5 pt-1', !toolbar && 'border-b border-border pb-1')}>
        <span className="w-8 shrink-0" aria-hidden="true" />
        <SimpleTooltip content={expanded ? t('designer.mobile.collapseSheet') : t('designer.mobile.expandSheet')}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 min-w-0 flex-1 touch-none"
            aria-label={expanded ? t('designer.mobile.collapseSheet') : t('designer.mobile.expandSheet')}
            aria-expanded={expanded}
            onPointerDown={(event) => {
              draggedRef.current = false
              dragRef.current = { pointerId: event.pointerId, startY: event.clientY, moved: false }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current
              if (!drag || drag.pointerId !== event.pointerId) return
              const offset = event.clientY - drag.startY
              if (!drag.moved && Math.abs(offset) < TAP_SLOP) return
              drag.moved = true
              setDragOffset(offset)
            }}
            onPointerUp={(event) => {
              const drag = dragRef.current
              if (!drag || drag.pointerId !== event.pointerId) return
              draggedRef.current = drag.moved
              finishDrag(drag.moved ? event.clientY - drag.startY : 0)
            }}
            onPointerCancel={() => finishDrag(0)}
            onClick={() => {
              // A drag also ends in a click; only a tap (or the keyboard) toggles the height.
              if (draggedRef.current) {
                draggedRef.current = false
                return
              }
              onExpandedChange(!expanded)
            }}
          >
            <span className="h-1.5 w-10 rounded-full bg-muted-foreground/40" aria-hidden="true" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content={t('common.close')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-8 shrink-0 text-muted-foreground"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            <X size={16} />
          </Button>
        </SimpleTooltip>
      </div>
      {toolbar && <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2">{toolbar}</div>}
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  )
}
