import { useCallback, useMemo } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { PROJECT_REFRESH_MS } from '@/features/projects/constants'
import type { TagValuesSource } from '@/features/tags/hooks'
import { tagValuesSocket } from '@/features/tags/services/tag-values-socket.service'
import type { TagWritePayload } from '@/features/tags/types'
import type { DataTableSource, TagListTableData, TagWriteValue } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'
import { isReleaseOutdated } from '../utils/runtime-release.utils'
import { runtimeKeys } from '../runtime.keys'
import {
  getRuntimeAccess,
  getRuntimePublication,
  getRuntimeState,
  getRuntimeDataTable,
  getRuntimeTagListPage,
  readRuntimeTagValues,
  writeRuntimeTagValue,
} from '../services/runtime.service'
import { runtimeTagValuesSocket } from '../services/runtime-socket.service'
import type { RuntimeCredential } from '../types/runtime.types'

export function useRuntimeAccess(projectId: string | undefined) {
  return useQuery({
    queryKey: runtimeKeys.access(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimeAccess(projectId ?? '', signal),
    enabled: Boolean(projectId),
    retry: false,
  })
}

interface RuntimeDataOptions {
  credential: RuntimeCredential
  /** Session the data is read for; part of the query keys. */
  viewerKey: string
  enabled: boolean
}

/**
 * The release the tab shows. It is read once and never refetched in the
 * background: a publish or rollback must not change the design an operator is
 * working with. `releaseId` pins the request to that release (409
 * `RELEASE_OUTDATED` once another one is active).
 */
export function useRuntimePublication(
  projectId: string | undefined,
  { credential, viewerKey, enabled, releaseId }: RuntimeDataOptions & { releaseId?: string },
) {
  return useQuery({
    // The pin is not part of the key: once loaded, the tab keeps its release.
    queryKey: runtimeKeys.publication(projectId ?? '', viewerKey),
    queryFn: ({ signal }) => getRuntimePublication(projectId ?? '', credential, releaseId, signal),
    enabled: Boolean(projectId) && enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** Running state, polled so starting/stopping the project takes effect without a reload. */
export function useRuntimeState(projectId: string | undefined, { credential, viewerKey, enabled }: RuntimeDataOptions) {
  return useQuery({
    queryKey: runtimeKeys.state(projectId ?? '', viewerKey),
    queryFn: ({ signal }) => getRuntimeState(projectId ?? '', credential, signal),
    enabled: Boolean(projectId) && enabled,
    refetchInterval: PROJECT_REFRESH_MS,
    retry: false,
  })
}

/** Live values through the runtime API: designer socket for designer accounts, runtime socket otherwise. */
export function useRuntimeTagSource(credential: RuntimeCredential): TagValuesSource {
  return useMemo(
    () => ({
      socket: credential === 'designer' ? tagValuesSocket : runtimeTagValuesSocket,
      read: (projectId, tagIds, mode, _consumer, signal) =>
        readRuntimeTagValues(projectId, credential, tagIds, mode, signal),
    }),
    [credential],
  )
}

/**
 * Rows and live values of tag list tables on the runtime page: pages come from
 * the runtime API (the table filter of the active release, checked against the
 * viewer's role) and values from the runtime tag source.
 */
export function useRuntimeTagListData(
  credential: RuntimeCredential,
  viewerKey: string,
  source: TagValuesSource,
  liveEnabled: boolean,
): TagListTableData {
  return useMemo(
    () => ({
      key: `runtime:${credential}:${viewerKey}`,
      page: (projectId, { widgetId, offset, limit }, signal) =>
        getRuntimeTagListPage(projectId, credential, { widgetId, offset, limit }, signal),
      live: { enabled: liveEnabled, consumer: 'runtime', source },
    }),
    [credential, liveEnabled, source, viewerKey],
  )
}

/** DATA_TABLE rows of the active release; the server runs the release's query. */
export function useRuntimeDataTableSource(credential: RuntimeCredential, viewerKey: string): DataTableSource {
  return useMemo(
    () => ({
      key: `runtime:${credential}:${viewerKey}`,
      fetch: (projectId, { widgetId }, signal) => getRuntimeDataTable(projectId, credential, widgetId, signal),
    }),
    [credential, viewerKey],
  )
}

/**
 * WRITE_TAG callback of runtime widgets; the server checks the role, the widget
 * and that `releaseId` (the release on screen) is still the active one.
 * `onOutdated` runs when a write is refused because another release is active.
 */
export function useRuntimeTagWriter(
  projectId: string | undefined,
  credential: RuntimeCredential,
  releaseId?: string,
  onOutdated?: () => void,
) {
  const { t } = useTranslation()
  const { mutateAsync } = useMutation({
    mutationFn: (payload: TagWritePayload) => writeRuntimeTagValue(projectId ?? '', credential, payload, releaseId),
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
          toast.error(t('runtime.release.writeOutdated'))
        } else toast.error(getErrorMessage(error, t('liveData.writeFailed')))
        return false
      }
    },
    [mutateAsync, onOutdated, projectId, t],
  )
}
