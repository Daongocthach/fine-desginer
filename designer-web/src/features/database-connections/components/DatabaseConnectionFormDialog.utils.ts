import type { TFunction } from 'i18next'
import type { DatabaseListResult } from '../types'
import { databaseTestErrorKey } from '../utils/database-connection-errors'

export type FormStep = 1 | 2

/** Database list loaded for one set of server settings. */
export type DatabaseListState = {
  fingerprint: string
  result?: DatabaseListResult
  error?: string
}

export type DatabaseStatus = { tone: 'muted' | 'error' | 'warning' | 'success'; text: string }

/** Hint line under the database field: loading, failure, result, stale or the default hint. */
export function databaseListStatus(
  t: TFunction,
  {
    isPending,
    visibleList,
    isStaleList,
  }: { isPending: boolean; visibleList: DatabaseListState | null; isStaleList: boolean },
): DatabaseStatus {
  const listResult = visibleList?.result
  if (isPending) {
    return { tone: 'muted', text: t('databaseConnections.form.databasesLoading') } as const
  }
  if (visibleList?.error) return { tone: 'error', text: visibleList.error } as const
  if (listResult && !listResult.success) {
    return {
      tone: 'error',
      text: t('databaseConnections.form.databasesFailed', {
        message: t(databaseTestErrorKey(listResult.errorCode)),
      }),
    } as const
  }
  if (listResult?.success) {
    return listResult.databases.length === 0
      ? ({ tone: 'warning', text: t('databaseConnections.form.databasesEmpty') } as const)
      : ({
          tone: 'success',
          text: t('databaseConnections.form.databasesLoaded', {
            count: listResult.databases.length,
            duration: listResult.durationMs,
          }),
        } as const)
  }
  if (isStaleList) {
    return { tone: 'warning', text: t('databaseConnections.form.databasesStale') } as const
  }
  return { tone: 'muted', text: t('databaseConnections.form.databasesHint') } as const
}
