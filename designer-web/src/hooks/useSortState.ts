import { useCallback, useState } from 'react'

export type SortOrder = 'asc' | 'desc'

export interface SortState<TField extends string> {
  field: TField
  order: SortOrder
}

/**
 * Sort field and direction for a list. Choosing the active field again flips
 * the direction; choosing another field starts at `newFieldOrder`.
 */
export function useSortState<TField extends string>(
  initialField: TField,
  initialOrder: SortOrder,
  newFieldOrder: SortOrder = 'asc',
) {
  const [sort, setSort] = useState<SortState<TField>>({ field: initialField, order: initialOrder })

  const toggleSort = useCallback(
    (field: TField) =>
      setSort((current) =>
        current.field === field
          ? { field, order: current.order === 'asc' ? 'desc' : 'asc' }
          : { field, order: newFieldOrder },
      ),
    [newFieldOrder],
  )

  return { sort, setSort, toggleSort }
}
