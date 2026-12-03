import { Folder } from 'lucide-react'
import { cn } from '@/utils/cn'
import { WidgetTypeIcon } from '../WidgetTypeIcon'
import { guideX } from './layers-panel.constants'

/**
 * Vertical guides of the ancestors plus this row's own branch (├ or └).
 * Root widgets (depth 1) sit directly under the screen row and draw no guides.
 */
export function TreeGuides({ depth, guides, isLast }: { depth: number; guides: readonly boolean[]; isLast: boolean }) {
  if (depth <= 1) return null
  const line = 'pointer-events-none absolute w-px bg-border'
  return (
    <>
      {guides.map((continues, level) =>
        continues && level > 0 ? (
          <span key={level} aria-hidden="true" className={cn(line, 'inset-y-0')} style={{ left: guideX(level + 1) }} />
        ) : null,
      )}
      <span
        aria-hidden="true"
        className={cn(line, 'top-0', isLast ? 'h-4' : 'bottom-0')}
        style={{ left: guideX(depth) }}
      />
      {/* Branch at the vertical centre of the 32 px row (top-4 = 16 px). */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-4 h-px w-2 bg-border"
        style={{ left: guideX(depth) }}
      />
    </>
  )
}

/** Icon of a layer: the palette icon of its widget type. */
export function LayerTypeIcon({
  type,
  isContainer,
  selected,
}: {
  type: string
  isContainer?: boolean
  selected: boolean
}) {
  const className = cn('h-3.5 w-3.5 shrink-0', selected ? 'text-primary' : 'text-muted-foreground')
  return isContainer ? (
    <Folder aria-hidden="true" strokeWidth={1.9} className={className} />
  ) : (
    <WidgetTypeIcon type={type} aria-hidden="true" strokeWidth={1.9} className={className} />
  )
}
