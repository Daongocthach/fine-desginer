import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { PaginationState } from '@/hooks/usePagination'
import { cn } from '@/utils/cn'

type Controls = Pick<
  PaginationState<unknown>,
  'page' | 'totalPages' | 'totalItems' | 'rangeStart' | 'rangeEnd' | 'setPage'
>

const pageButtonClassName = 'h-7 w-7 min-w-0 rounded-md p-0 text-xs font-normal active:scale-100 disabled:opacity-40'

interface ProjectsPaginationProps {
  pagination: Controls
  className?: string
  /** Plural noun after the count; defaults to "projects". */
  itemsLabel?: string
}

/** "Showing x–y of z projects" and compact page buttons, pinned under a list table (projects, users…). */
export function ProjectsPagination({ pagination, className, itemsLabel }: ProjectsPaginationProps) {
  const { t } = useTranslation()
  const { page, totalPages, totalItems, rangeStart, rangeEnd, setPage } = pagination

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-between gap-3 border-t border-pj-border bg-pj-surface px-4 py-3 text-xs',
        className,
      )}
    >
      <span className="text-pj-muted">
        {t('pagination.showingRange', {
          from: rangeStart,
          to: rangeEnd,
          total: totalItems,
          items: itemsLabel ?? t('pagination.projects'),
        })}
      </span>
      <nav className="flex items-center gap-1" aria-label={t('pagination.label')}>
        <Button
          variant="ghost"
          type="button"
          className={cn(pageButtonClassName, 'text-pj-muted hover:bg-pj-hover')}
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          aria-label={t('pagination.goToPrevious')}
        >
          <ChevronLeft size={16} />
        </Button>
        {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
          <Button
            variant="ghost"
            key={number}
            type="button"
            onClick={() => setPage(number)}
            aria-current={number === page ? 'page' : undefined}
            aria-label={t('pagination.goToPage', { page: number })}
            className={cn(
              pageButtonClassName,
              number === page
                ? 'bg-pj-accent-soft font-medium text-pj-accent shadow-xs'
                : 'text-pj-fg-2 hover:bg-pj-hover',
            )}
          >
            {number}
          </Button>
        ))}
        <Button
          variant="ghost"
          type="button"
          className={cn(pageButtonClassName, 'text-pj-muted hover:bg-pj-hover')}
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
          aria-label={t('pagination.goToNext')}
        >
          <ChevronRight size={16} />
        </Button>
      </nav>
    </div>
  )
}
