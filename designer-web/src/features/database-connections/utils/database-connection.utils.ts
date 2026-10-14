import { Dispatch, SetStateAction } from 'react'
import { DEFAULT_DATABASE_PORTS } from '../constants'
import { DatabaseConnectionFormValues } from '../schemas'
import { DatabaseType } from '../types'
import { toConfigPayload } from './database-connection.mapper'

export function nextPortForType(
  previousType: DatabaseType,
  nextType: DatabaseType,
  currentPort: number,
): number {
  if (
    !Number.isFinite(currentPort) ||
    currentPort === DEFAULT_DATABASE_PORTS[previousType]
  ) {
    return DEFAULT_DATABASE_PORTS[nextType]
  }
  return currentPort
}

export function connectionFingerprint(values: DatabaseConnectionFormValues): string {
  const config = toConfigPayload(values)
  return JSON.stringify({
    ...config,
    password: values.password,
  })
}

export function toServerPagination({
  total,
  page,
  pageSize,
  setPage,
  setPageSize,
}: {
  total: number
  page: number
  pageSize: number
  setPage: Dispatch<SetStateAction<number>>
  setPageSize: Dispatch<SetStateAction<number>>
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const rangeStart = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const rangeEnd = Math.min(safePage * pageSize, total)

  return {
    page: safePage,
    pageSize,
    totalItems: total,
    totalPages,
    rangeStart,
    rangeEnd,
    canPrevious: safePage > 1,
    canNext: safePage < totalPages,
    setPage,
    setPageSize,
    previousPage: () => setPage((p) => Math.max(1, p - 1)),
    nextPage: () => setPage((p) => Math.min(totalPages, p + 1)),
  }
}


/** Identifies the server settings a database list was loaded for (database name excluded). */
export function serverFingerprint(values: DatabaseConnectionFormValues): string {
  const config: Partial<ReturnType<typeof toConfigPayload>> = toConfigPayload(values)
  delete config.databaseName
  return JSON.stringify({ ...config, password: values.password })
}
