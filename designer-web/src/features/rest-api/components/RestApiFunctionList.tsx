import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import type { RestFunction } from '../types/rest-api.types'
import { RestMethodBadge } from './RestMethodBadge'

/** Saved requests as rows: method chip and name. Shared by the sidebar and the client dialog. */
export function RestApiFunctionList({
  items,
  selectedId,
  onSelect,
  className,
}: {
  items: readonly RestFunction[]
  selectedId?: string | null
  onSelect: (item: RestFunction) => void
  className?: string
}) {
  return (
    <ul className={cn('space-y-0.5', className)}>
      {items.map((item) => {
        const selected = item.id === selectedId
        return (
          <li key={item.id}>
            <Button
              type="button"
              variant="ghost"
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(item)}
              className={cn(
                'relative h-auto w-full items-start justify-start gap-2.5 rounded-md px-2.5 py-2 text-left font-normal text-foreground',
                selected
                  ? 'bg-muted before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary'
                  : 'hover:bg-accent/60',
              )}
            >
              <RestMethodBadge method={item.method} className="mt-px" />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">{item.name}</span>
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
