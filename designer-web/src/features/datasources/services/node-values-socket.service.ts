import { useAuthStore } from '@/providers/auth/authStore'
import { API_URL, refreshSession } from '@/services/api'
import type { OpcUaNodeValue } from '../types'

/**
 * - `idle`: nothing watched, no connection.
 * - `connecting`: first attempt; callers wait instead of polling.
 * - `open`: authenticated, values are pushed.
 * - `unavailable`: the socket failed, is refused or not supported; callers
 *   poll over HTTP while it reconnects in the background.
 */
export type NodeValuesSocketStatus = 'idle' | 'connecting' | 'open' | 'unavailable'

export interface NodeValuesWatchHandlers {
  /** Current values of newly watched nodes, then changed values only. */
  onValues: (values: OpcUaNodeValue[]) => void
  /** The server refused the watch (unknown connection, validation). */
  onError: (error: { code: string; message: string }) => void
}

type ServerMessage =
  | { type: 'ready' }
  | { type: 'values'; id: number; values: OpcUaNodeValue[] }
  | { type: 'error'; id?: number; code: string; message: string }

/** Path below the API base URL; must match the server's NODE_VALUES_WS_PATH. */
const SOCKET_PATH = '/datasource-nodes/ws'
const CLOSE_UNAUTHORIZED = 4401
const CLOSE_FORBIDDEN = 4403
const CONNECT_TIMEOUT_MS = 5_000
/** The connection stays open this long after the last watch ended. */
const IDLE_CLOSE_MS = 10_000
const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 10_000]

/** ws(s):// URL of the node value socket, next to the HTTP API. */
export function nodeValuesSocketUrl(apiUrl = API_URL, location: Pick<Location, 'href'> = window.location) {
  const url = new URL(`${apiUrl.replace(/\/$/, '')}${SOCKET_PATH}`, location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

interface Watch {
  id: number
  /** Project owning the connection; the server checks membership. */
  projectId: string
  datasourceId: string
  nodeIds: readonly string[]
  handlers: NodeValuesWatchHandlers
}

/**
 * WebSocket for live values of raw OPC UA nodes in the connection browser,
 * separate from the tag value socket. One watch at a time: `watch` replaces
 * the previous one. The access token is sent as the first message (never in
 * the URL) and again when it changes; an expired token is refreshed once.
 */
export class NodeValuesSocket {
  private socket: WebSocket | null = null
  private currentStatus: NodeValuesSocketStatus = 'idle'
  private readonly statusListeners = new Set<() => void>()
  private current: Watch | null = null
  private nextId = 1
  private failures = 0
  private ready = false
  private forbidden = false
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
  private connectTimer: ReturnType<typeof setTimeout> | undefined
  private idleTimer: ReturnType<typeof setTimeout> | undefined
  private unsubscribeAuth: (() => void) | null = null
  private sentToken: string | null = null

  constructor(
    private readonly url: () => string = () => nodeValuesSocketUrl(),
    private readonly createSocket: (url: string) => WebSocket = (url) => new WebSocket(url),
  ) {}

  onStatus = (listener: () => void) => {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  getStatus = () => this.currentStatus

  /** Watches `nodeIds` of a connection (replacing any earlier watch); returns the stop function. */
  watch(
    projectId: string,
    datasourceId: string,
    nodeIds: readonly string[],
    handlers: NodeValuesWatchHandlers,
  ): () => void {
    const watch: Watch = { id: this.nextId++, projectId, datasourceId, nodeIds, handlers }
    this.current = watch
    clearTimeout(this.idleTimer)
    if (this.ready) this.sendWatch(watch)
    else this.connect()
    return () => {
      if (this.current !== watch) return
      this.current = null
      if (this.ready) this.send({ type: 'unwatch' })
      clearTimeout(this.idleTimer)
      this.idleTimer = setTimeout(() => this.shutdown(), IDLE_CLOSE_MS)
    }
  }

  /** Closes the connection and forgets the watch (tests, logout). */
  reset() {
    this.current = null
    this.forbidden = false
    this.shutdown()
  }

  private connect() {
    if (this.socket || this.reconnectTimer) return
    if (typeof WebSocket === 'undefined' || this.forbidden) {
      this.setStatus('unavailable')
      return
    }
    const token = useAuthStore.getState().accessToken
    if (!token) {
      this.fail()
      return
    }
    if (this.currentStatus === 'idle') this.setStatus('connecting')
    this.watchToken()
    let socket: WebSocket
    try {
      socket = this.createSocket(this.url())
    } catch {
      this.fail()
      return
    }
    this.socket = socket
    this.ready = false
    this.connectTimer = setTimeout(() => socket.close(), CONNECT_TIMEOUT_MS)
    socket.onopen = () => this.sendToken(useAuthStore.getState().accessToken)
    socket.onmessage = (event) => this.receive(event.data)
    socket.onclose = (event) => {
      if (this.socket === socket) this.closed(event.code)
    }
    socket.onerror = () => undefined
  }

  private receive(data: unknown) {
    if (typeof data !== 'string') return
    let message: ServerMessage
    try {
      message = JSON.parse(data) as ServerMessage
    } catch {
      return
    }
    if (message.type === 'ready') {
      clearTimeout(this.connectTimer)
      this.ready = true
      this.failures = 0
      this.setStatus('open')
      if (this.current) this.sendWatch(this.current)
      return
    }
    const watch = this.current
    // Messages of an older watch (before it was replaced) are dropped.
    if (!watch || message.id !== watch.id) return
    if (message.type === 'values') watch.handlers.onValues(message.values)
    else if (message.type === 'error') watch.handlers.onError({ code: message.code, message: message.message })
  }

  private closed(code: number) {
    clearTimeout(this.connectTimer)
    this.socket = null
    this.ready = false
    this.sentToken = null
    if (!this.current) {
      this.shutdown()
      return
    }
    if (code === CLOSE_FORBIDDEN) {
      // No permission: retrying cannot help; callers fall back to HTTP (which reports 403).
      this.forbidden = true
      this.setStatus('unavailable')
      return
    }
    if (code === CLOSE_UNAUTHORIZED && this.failures === 0) {
      this.failures = 1
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = undefined
        refreshSession().then(
          () => this.connect(),
          () => this.fail(),
        )
      }, 0)
      return
    }
    this.fail()
  }

  private fail() {
    this.setStatus('unavailable')
    if (!this.current || this.reconnectTimer) return
    const delay = RECONNECT_DELAYS_MS[Math.min(this.failures, RECONNECT_DELAYS_MS.length - 1)]
    this.failures += 1
    this.reconnectTimer = setTimeout(
      () => {
        this.reconnectTimer = undefined
        this.connect()
      },
      delay + Math.random() * 500,
    )
  }

  private shutdown() {
    clearTimeout(this.idleTimer)
    clearTimeout(this.reconnectTimer)
    clearTimeout(this.connectTimer)
    this.reconnectTimer = undefined
    this.unsubscribeAuth?.()
    this.unsubscribeAuth = null
    const socket = this.socket
    this.socket = null
    this.ready = false
    this.sentToken = null
    this.failures = 0
    socket?.close(1000)
    this.setStatus('idle')
  }

  private watchToken() {
    if (this.unsubscribeAuth) return
    this.unsubscribeAuth = useAuthStore.subscribe((state) => {
      const token = state.accessToken
      if (!token) {
        this.socket?.close(1000)
        return
      }
      if (this.socket?.readyState === WebSocket.OPEN) this.sendToken(token)
    })
  }

  private sendToken(token: string | null) {
    if (!token || token === this.sentToken) return
    this.sentToken = token
    this.send({ type: 'auth', token })
  }

  private sendWatch({ id, projectId, datasourceId, nodeIds }: Watch) {
    this.send({ type: 'watch', id, projectId, datasourceId, nodeIds })
  }

  private send(message: Record<string, unknown>) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private setStatus(status: NodeValuesSocketStatus) {
    if (status === this.currentStatus) return
    this.currentStatus = status
    for (const listener of this.statusListeners) listener()
  }
}

/** The app's shared node value socket. */
export const nodeValuesSocket = new NodeValuesSocket()
