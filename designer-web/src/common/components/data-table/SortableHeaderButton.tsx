import type { ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SortOrder } from '@/hooks/useSortState'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

interface SortableHeaderButtonProps {
  children: ReactNode
  /** Direction when this column is the active sort; undefined otherwise. */
  activeOrder?: SortOrder
  onSort: () => void
  /** Some columns sort without showing the arrow icon. */
  hideIcon?: boolean
  className?: string
}

/** Column header that toggles sorting. The active direction is announced to assistive technology. */
export function SortableHeaderButton({
  children,
  activeOrder,
  onSort,
  hideIcon,
  className,
}: SortableHeaderButtonProps) {
  const { t } = useTranslation()

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onSort}
      className={cn(
        'group h-auto gap-1.5 rounded-none p-0 text-[length:inherit] [text-transform:inherit] font-semibold text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground active:scale-100',
        className,
      )}
    >
      <span>{children}</span>
      {!hideIcon && (
        <ChevronsUpDown
          size={13}
          className={cn(
            'transition-colors shrink-0',
            activeOrder ? 'text-primary' : 'text-muted-foreground/70 group-hover:text-foreground/80',
          )}
          aria-hidden="true"
        />
      )}
      {activeOrder && (
        <span className="sr-only">
          {activeOrder === 'asc' ? t('table.sortedAscending') : t('table.sortedDescending')}
        </span>
      )}
    </Button>
  )
}
