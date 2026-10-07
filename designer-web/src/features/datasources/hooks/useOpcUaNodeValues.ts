import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ApiError } from '@/services/api'
import { datasourceKeys } from '../datasources.keys'
import { nodeValuesSocket, readOpcUaNodes, type NodeValuesSocket } from '../services'
import type { OpcUaNodeValue } from '../types'

/** HTTP fallback: how often values are re-read while the socket is unavailable. */
export const OPC_UA_NODE_VALUES_REFRESH_MS = 2_000
/** Most nodes watched at once; must not exceed the server's NODE_WS_MAX_NODES. */
export const OPC_UA_NODE_VALUES_MAX = 500
/** Scrolling settles this long before the watched set is sent. */
const WATCH_DEBOUNCE_MS = 150

const EMPTY_VALUES: ReadonlyMap<string, OpcUaNodeValue> = new Map()

/**
 * Live values of `nodeIds` (the variables visible in the browser), straight
 * from the connection and without tags. Values are pushed over the node value
 * WebSocket (OPC UA subscription on the server, changes only); while the
 * socket is unavailable they are polled over HTTP instead. Nothing is read
 * while `enabled` is false. Mount with `key={datasourceId}`.
 */
export function useOpcUaNodeValues(
  projectId: string,
  datasourceId: string,
  nodeIds: readonly string[],
  enabled = true,
  socket: NodeValuesSocket = nodeValuesSocket,
) {
  const ids = useMemo(() => [...new Set(nodeIds)].slice(0, OPC_UA_NODE_VALUES_MAX), [nodeIds])
  const nodeKey = useMemo(() => [...ids].sort().join('\n'), [ids])

  // The set sent to the server follows the rows in view once scrolling settles.
  const [watchedKey, setWatchedKey] = useState(nodeKey)
  useEffect(() => {
    const timer = setTimeout(() => setWatchedKey(nodeKey), WATCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [nodeKey])

  const status = useSyncExternalStore(socket.onStatus, socket.getStatus)
  const [pushed, setPushed] = useState<ReadonlyMap<string, OpcUaNodeValue>>(EMPTY_VALUES)
  const [pushError, setPushError] = useState<ApiError | null>(null)
  const active = enabled && watchedKey.length > 0

  useEffect(() => {
    if (!active) return
    return socket.watch(projectId, datasourceId, watchedKey.split('\n'), {
      onValues: (values) => {
        setPushError(null)
        setPushed((current) => {
          const next = new Map(current)
          for (const value of values) next.set(value.nodeId, value)
          return next
        })
      },
      onError: ({ code, message }) =>
        setPushError(
          new ApiError(message, {
            code,
            status: code === 'NOT_FOUND' ? 404 : code === 'BAD_REQUEST' ? 400 : code === 'FORBIDDEN' ? 403 : 502,
          }),
        ),
    })
  }, [active, datasourceId, projectId, socket, watchedKey])

  // HTTP polling only while the socket cannot be used.
  const polling = active && status === 'unavailable'
  const query = useQuery({
    queryKey: datasourceKeys.nodeValues(projectId, datasourceId, watchedKey),
    queryFn: ({ signal }) => readOpcUaNodes(projectId, datasourceId, watchedKey.split('\n'), signal),
    enabled: polling,
    placeholderData: keepPreviousData,
    refetchInterval: (current) => (current.state.error ? false : OPC_UA_NODE_VALUES_REFRESH_MS),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  })
  const polled = useMemo(
    () => (query.data ? new Map(query.data.values.map((entry) => [entry.nodeId, entry])) : EMPTY_VALUES),
    [query.data],
  )

  return {
    values: polling ? polled : pushed,
    error: polling ? query.error : pushError,
    /** `push` over the WebSocket, `poll` over HTTP. */
    transport: polling ? ('poll' as const) : ('push' as const),
  }
}
