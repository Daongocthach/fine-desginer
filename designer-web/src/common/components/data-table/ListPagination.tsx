import { useTranslation } from 'react-i18next'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/common/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { PAGE_SIZE_OPTIONS, type PaginationState } from '@/hooks/usePagination'
import { cn } from '@/utils/cn'

const containerVariants = {
  /** Pinned under a table inside the same card. */
  footer:
    'shrink-0 border-t border-slate-200 bg-slate-50/90 dark:border-slate-800/80 dark:bg-[#09101d]/80 backdrop-blur px-4 py-3',
  /** Standalone card below a grid. */
  card: 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] px-4 py-3 shadow-xs shrink-0',
} as const

type PaginationControls = Pick<
  PaginationState<unknown>,
  'page' | 'pageSize' | 'totalPages' | 'totalItems' | 'rangeStart' | 'rangeEnd' | 'setPage' | 'setPageSize'
>

export interface ListPaginationProps {
  pagination: PaginationControls
  /** Plural noun for the listed items, e.g. `t('pagination.projects')`. */
  itemsLabel: string
  variant?: keyof typeof containerVariants
  className?: string
}

/** "Showing x – y of z" summary, page buttons and rows-per-page selector. */
export function ListPagination({ pagination, itemsLabel, variant = 'footer', className }: ListPaginationProps) {
  const { t } = useTranslation()
  const { page, pageSize, totalPages, totalItems, rangeStart, rangeEnd, setPage, setPageSize } = pagination

  return (
    <div
      className={cn(
        containerVariants[variant],
        'flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400',
        className,
      )}
    >
      <div>{t('pagination.showing', { from: rangeStart, to: rangeEnd, total: totalItems, items: itemsLabel })}</div>

      <div className="flex items-center gap-4">
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious disabled={page <= 1} onClick={() => setPage(page - 1)} />
            </PaginationItem>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
              <PaginationItem key={number}>
                <PaginationLink
                  isActive={number === page}
                  onClick={() => setPage(number)}
                  aria-label={t('pagination.goToPage', { page: number })}
                >
                  {number}
                </PaginationLink>
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext disabled={page >= totalPages} onClick={() => setPage(page + 1)} />
            </PaginationItem>
          </PaginationContent>
        </Pagination>

        <Select value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
          <SelectTrigger label={t('pagination.perPageLabel')} labelPlacement="left" className="h-8 w-[76px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" className="text-xs">
            {PAGE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
