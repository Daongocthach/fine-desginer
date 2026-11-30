import { useCallback, useMemo } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast, toastError } from '@/common/components/ui/sonner'
import { PROJECT_REFRESH_MS } from '@/features/projects/constants'
import type { TagValuesSource } from '@/features/tags/hooks'
import type { TagWritePayload } from '@/features/tags/types'
import type { DataTableSource, TagListTableData, TagWriteValue } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'
import { isReleaseOutdated } from '../utils/runtime-release.utils'
import { runtimeKeys } from '../runtime.keys'
import {
  getRuntimePublication,
  getRuntimeState,
  getRuntimeDataTable,
  getRuntimeTagListPage,
  readRuntimeTagValues,
  writeRuntimeTagValue,
} from '../services/runtime.service'
import { runtimeTagValuesSocket } from '../services/runtime-socket.service'

interface RuntimePublicationOptions {
  enabled?: boolean
  releaseId?: string
}

/**
 * The release the tab shows. It is read once and never refetched in the
 * background: a publish or rollback must not change the design an operator is
 * working with. `releaseId` pins the request to that release (409
 * `RELEASE_OUTDATED` once another one is active).
 */
export function useRuntimePublication(
  projectId: string | undefined,
  { enabled = true, releaseId }: RuntimePublicationOptions = {},
) {
  return useQuery({
    queryKey: runtimeKeys.publication(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimePublication(projectId ?? '', releaseId, signal),
    enabled: Boolean(projectId) && enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** Running state, polled so starting/stopping the project takes effect without a reload. */
export function useRuntimeState(projectId: string | undefined, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: runtimeKeys.state(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeState(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
    refetchInterval: PROJECT_REFRESH_MS,
    retry: false,
  })
}

/** Live values through the runtime API and the runtime socket. */
export const RUNTIME_TAG_SOURCE: TagValuesSource = {
  socket: runtimeTagValuesSocket,
  read: (projectId, tagIds, mode, _consumer, signal) => readRuntimeTagValues(projectId, tagIds, mode, signal),
}

/**
 * Rows and live values of tag list tables on the runtime page: pages come from
 * the runtime API and values from the runtime tag source.
 */
export function useRuntimeTagListData(
  keySuffix: string,
  source: TagValuesSource,
  liveEnabled: boolean,
): TagListTableData {
  return useMemo(
    () => ({
      key: `runtime:${keySuffix}`,
      page: (projectId, { widgetId, offset, limit }, signal) =>
        getRuntimeTagListPage(projectId, { widgetId, offset, limit }, signal),
      live: { enabled: liveEnabled, consumer: 'runtime', source },
    }),
    [keySuffix, liveEnabled, source],
  )
}

/** DATA_TABLE rows of the active release; the server runs the release's query. */
export function useRuntimeDataTableSource(keySuffix: string): DataTableSource {
  return useMemo(
    () => ({
      key: `runtime:${keySuffix}`,
      fetch: (projectId, { widgetId }, signal) => getRuntimeDataTable(projectId, widgetId, signal),
    }),
    [keySuffix],
  )
}

/**
 * Writes a tag value over the runtime API. The release on screen is sent with
 * the write, so an outdated tab cannot change values with old limits or rules.
 * A 409 `RELEASE_OUTDATED` marks the tab as outdated (the notice prompts the
 * operator to reload).
 */
export function useRuntimeTagWriter(projectId: string | undefined, releaseId?: string, onOutdated?: () => void) {
  const { t } = useTranslation()
  const { mutateAsync } = useMutation({
    mutationFn: (payload: TagWritePayload) => writeRuntimeTagValue(projectId ?? '', payload, releaseId),
  })
  // Resolves true on success and false on failure (after the toast); never rejects.
  return useCallback(
    async (tagId: string, value: TagWriteValue): Promise<boolean> => {
      if (!projectId) return false
      try {
        await mutateAsync({ tagId, value })
        toast.success(t('liveData.writeSuccess', { value: String(value) }))
        return true
      } catch (error) {
        if (isReleaseOutdated(error)) {
          onOutdated?.()
          toastError(t('runtime.release.writeOutdated'))
        } else toastError(getErrorMessage(error, t('liveData.writeFailed')))
        return false
      }
    },
    [mutateAsync, onOutdated, projectId, t],
  )
}
