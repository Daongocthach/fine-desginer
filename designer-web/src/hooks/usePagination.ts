import { useCallback, useMemo, useState } from 'react'

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const

/**
 * Client-side pagination over an already filtered list. The current page is
 * clamped when the list shrinks, so callers never see an empty page.
 */
export function usePagination<T>(items: readonly T[], initialPageSize = 20) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSizeState] = useState(initialPageSize)

  const totalItems = items.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [currentPage, items, pageSize])

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size)
    setPage(1)
  }, [])

  const resetPage = useCallback(() => setPage(1), [])

  return {
    page: currentPage,
    pageSize,
    totalItems,
    totalPages,
    pageItems,
    /** 1-based index of the first item on the page (0 when the list is empty). */
    rangeStart: totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1,
    rangeEnd: Math.min(currentPage * pageSize, totalItems),
    setPage,
    setPageSize,
    resetPage,
  }
}

export type PaginationState<T> = ReturnType<typeof usePagination<T>>
