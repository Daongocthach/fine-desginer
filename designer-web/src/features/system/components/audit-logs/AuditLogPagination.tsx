import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { PaginationState } from '@/hooks/usePagination'
import { AUDIT_PAGE_SIZE_OPTIONS } from '../../utils/audit-log.utils'

type Pagination = Pick<
  PaginationState<unknown>,
  'page' | 'pageSize' | 'totalPages' | 'totalItems' | 'setPage' | 'setPageSize'
>

export function AuditLogPagination({ pagination }: { pagination: Pagination }) {
  const { t } = useTranslation()
  const { page, pageSize, totalPages, totalItems, setPage, setPageSize } = pagination

  return (
    <div className="bg-slate-50 px-4 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:bg-[#080f1c] dark:border-slate-800 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <Select value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
          <SelectTrigger
            label={t('auditLogs.showingLabel')}
            labelPlacement="left"
            labelClassName="font-normal"
            className="h-8 w-[96px] text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {AUDIT_PAGE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {t('auditLogs.rowsLabel', { count: size })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span>
          {t('auditLogs.outOfTotal')} <strong className="text-slate-900 dark:text-white">{totalItems}</strong>{' '}
          {t('auditLogs.recordsLabel')}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          {t('pagination.previous')}
        </Button>
        <span>
          {t('pagination.page')} <strong className="text-slate-900 dark:text-white">{page}</strong> / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          {t('pagination.next')}
        </Button>
      </div>
    </div>
  )
}
