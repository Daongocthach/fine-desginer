import type { ReactNode } from 'react'
import { ArrowUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { SortOrder } from '@/hooks/useSortState'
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
    <button
      type="button"
      onClick={onSort}
      className={cn(
        'inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer',
        className,
      )}
    >
      <span>{children}</span>
      {!hideIcon && <ArrowUpDown size={12} aria-hidden="true" />}
      {activeOrder && (
        <span className="sr-only">
          {activeOrder === 'asc' ? t('table.sortedAscending') : t('table.sortedDescending')}
        </span>
      )}
    </button>
  )
}
