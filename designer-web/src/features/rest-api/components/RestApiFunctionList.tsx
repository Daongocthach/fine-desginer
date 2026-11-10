import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import type { RestFunction } from '../types/rest-api.types'
import { RestMethodBadge } from './RestMethodBadge'

/** Saved requests as rows: method, name and the description. Shared by the sidebar and the client dialog. */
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
    <ul className={cn('space-y-1', className)}>
      {items.map((item) => {
        const selected = item.id === selectedId
        return (
          <li key={item.id}>
            <Button
              type="button"
              variant="ghost"
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(item)}
              className={cn('h-auto w-full justify-start gap-2 px-2 py-1.5 text-left', selected && 'bg-accent')}
            >
              <RestMethodBadge method={item.method} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{item.name}</span>
                {item.description && (
                  <span className="block truncate text-2xs font-normal text-muted-foreground">{item.description}</span>
                )}
              </span>
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
