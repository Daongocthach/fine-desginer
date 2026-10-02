import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { readTagValues, tagValuesSocket } from '../services'
import type { TagValuesSocket } from '../services/tag-values-socket.service'
import { tagValueKeys } from '../tags.keys'
import type { TagValueConsumer, TagValueMode, TagValueSnapshotResponse } from '../types'
import { applyTagValueDelta } from '../utils/tag-values.utils'

/** Fallback polling interval while the WebSocket is unavailable. */
export const TAG_VALUES_REFETCH_MS = 2_000

interface UseTagValuesOptions {
  mode?: TagValueMode
  enabled?: boolean
  consumer?: TagValueConsumer
  /** Only these tags are read (see `boundTagIds`), so the request follows the open screen. */
  tagIds?: readonly string[]
  /** Socket and polling request; the runtime page passes its own (runtime session). */
  source?: TagValuesSource
}

/** Where values come from: a socket for pushes and an HTTP read for polling. */
export interface TagValuesSource {
  socket: TagValuesSocket
  read: (
    projectId: string,
    tagIds: readonly string[],
    mode: TagValueMode,
    consumer: TagValueConsumer,
    signal?: AbortSignal,
  ) => Promise<TagValueSnapshotResponse>
}

const DESIGNER_SOURCE: TagValuesSource = { socket: tagValuesSocket, read: readTagValues }

const NO_TAG_IDS: readonly string[] = []

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

const pageVisible = () => document.visibilityState !== 'hidden'

/**
 * Live values of the given tags of a project.
 *
 * Values are pushed over the shared WebSocket: a snapshot, then only changed
 * tags, written into the query cache so consumers read `data` as before. While
 * the socket is unavailable (or the server refused the subscription), the same
 * query polls `POST /tag-values` every 2 s instead. Hidden pages neither
 * subscribe nor poll.
 *
 * The subscription follows the tag set, not the array identity: callers may
 * pass a new array with the same IDs (e.g. after a widget moved) without
 * resubscribing or refetching.
 */
export function useTagValues(
  projectId: string | undefined,
  {
    mode = 'simulator',
    enabled = true,
    consumer = 'designer',
    tagIds = NO_TAG_IDS,
    source = DESIGNER_SOURCE,
  }: UseTagValuesOptions = {},
) {
  const { socket, read } = source
  const queryClient = useQueryClient()
  const active = Boolean(projectId) && enabled && tagIds.length > 0
  // Thousands of IDs would be hashed on every render as part of the key; a
  // digest computed once per list keeps the key small.
  const tagDigest = useMemo(() => tagIdsDigest(tagIds), [tagIds])
  // Read by the subscription effect, which re-runs only when the digest (part
  // of `requestKey`) changes. Layout effects run before effects, so it is current.
  const tagIdsRef = useRef(tagIds)
  useLayoutEffect(() => {
    tagIdsRef.current = tagIds
  })
  const queryKey = useMemo(
    () => tagValueKeys.read(projectId ?? '', mode, consumer, tagDigest),
    [consumer, mode, projectId, tagDigest],
  )
  const requestKey = queryKey.join('|')
  const visible = useSyncExternalStore(subscribeVisibility, pageVisible)
  const socketStatus = useSyncExternalStore(socket.onStatus, socket.getStatus)
  const [refusedKey, setRefusedKey] = useState<string | null>(null)
  const refused = refusedKey === requestKey

  useEffect(() => {
    if (!active || !visible || refused || !projectId) return
    // Stays subscribed while the socket reconnects, so pushing resumes by itself.
    return socket.subscribe(
      { projectId, tagIds: tagIdsRef.current, mode, consumer },
      {
        onSnapshot: (snapshot) => queryClient.setQueryData(queryKey, snapshot),
        onDelta: (delta) =>
          queryClient.setQueryData<TagValueSnapshotResponse>(
            queryKey,
            (current) => current && applyTagValueDelta(current, delta),
          ),
        onError: () => setRefusedKey(requestKey),
      },
    )
  }, [active, consumer, mode, projectId, queryClient, queryKey, refused, requestKey, socket, visible])

  // A hidden page does not poll either; the query refetches when it is shown again.
  const polling = active && visible && (refused || socketStatus === 'unavailable')
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => read(projectId ?? '', tagIdsRef.current, mode, consumer, signal),
    enabled: polling,
    // Keep showing the last values while the tag list changes (screen or popup
    // switch), but never for a disabled hook.
    placeholderData: active ? keepPreviousData : undefined,
    refetchInterval: polling ? TAG_VALUES_REFETCH_MS : false,
    refetchIntervalInBackground: false,
    staleTime: 1_500,
    retry: false,
  })
}

/** Count plus a 32-bit FNV-1a digest of the ordered IDs. */
export function tagIdsDigest(tagIds: readonly string[]): string {
  let hash = 0x811c9dc5
  for (const id of tagIds) {
    for (let index = 0; index < id.length; index += 1) {
      hash ^= id.charCodeAt(index)
      hash = Math.imul(hash, 0x01000193)
    }
    hash ^= 0x2c // separator, so ['ab','c'] and ['a','bc'] differ
    hash = Math.imul(hash, 0x01000193)
  }
  return `${tagIds.length}:${(hash >>> 0).toString(36)}`
}
