import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/services/api/api-error'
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
  const backoffs = useRef(new Map<string, { failures: number; until: number }>())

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
  useEffect(() => {
    if (!polling) void queryClient.cancelQueries({ queryKey, exact: true })
  }, [polling, queryClient, queryKey])
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const backoff = backoffs.current.get(requestKey) ?? { failures: 0, until: 0 }
      backoffs.current.set(requestKey, backoff)
      // Preserve the cooldown across focus, visibility changes and manual refetches.
      const delay = backoff.until - Date.now()
      if (delay > 0) await waitForCooldown(delay, signal)
      try {
        const snapshot = await read(projectId ?? '', tagIdsRef.current, mode, consumer, signal)
        backoff.failures = 0
        backoff.until = 0
        return snapshot
      } catch (error) {
        if (!signal.aborted) {
          backoff.failures += 1
          const delay = Math.min(60_000, TAG_VALUES_REFETCH_MS * 2 ** Math.min(backoff.failures, 5))
          backoff.until =
            Date.now() +
            Math.max(
              delay,
              error instanceof ApiError && error.status === 429 ? 60_000 : 0,
              error instanceof ApiError ? (error.retryAfterMs ?? 0) : 0,
            )
        }
        throw error
      }
    },
    enabled: (query) => polling && !isPermanentReadError(query.state.error),
    // Keep showing the last values while the tag list changes (screen or popup
    // switch), but never for a disabled hook.
    placeholderData: active ? keepPreviousData : undefined,
    refetchInterval: (query) => {
      if (!polling) return false
      const error = query.state.error
      // These requests cannot succeed by retrying the same credentials/payload.
      if (isPermanentReadError(error)) return false
      return Math.max(TAG_VALUES_REFETCH_MS, (backoffs.current.get(requestKey)?.until ?? 0) - Date.now())
    },
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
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

function waitForCooldown(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, delay)
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
  })
}

function isPermanentReadError(error: unknown): boolean {
  return error instanceof ApiError && [400, 401, 403, 404, 422].includes(error.status ?? 0)
}
