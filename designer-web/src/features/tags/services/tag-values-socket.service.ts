import { useAuthStore } from '@/providers/auth/authStore'
import { API_URL, refreshSession } from '@/services/api'
import type { TagValueConsumer, TagValueDelta, TagValueMode, TagValueSnapshotResponse } from '../types'

/**
 * - `idle`: no subscription, no connection.
 * - `connecting`: first connection attempt; callers wait instead of polling.
 * - `open`: authenticated, subscriptions are pushed.
 * - `unavailable`: the WebSocket failed or is not supported; callers poll over
 *   HTTP while it reconnects in the background.
 */
export type TagValuesSocketStatus = 'idle' | 'connecting' | 'open' | 'unavailable'

export interface TagValuesSubscriptionRequest {
  projectId: string
  tagIds: readonly string[]
  mode: TagValueMode
  consumer: TagValueConsumer
}

export interface TagValuesSubscriptionHandlers {
  /** Full values of the subscription; replaces earlier ones. */
  onSnapshot: (snapshot: TagValueSnapshotResponse) => void
  /** Changed values only. */
  onDelta: (delta: TagValueDelta) => void
  /** The server refused the subscription (access, validation); poll instead. */
  onError: (error: { code: string; message: string }) => void
}

type ServerMessage =
  | { type: 'ready' }
  | ({ type: 'snapshot'; id: number } & Omit<TagValueSnapshotResponse, 'mode'>)
  | ({ type: 'delta'; id: number } & TagValueDelta)
  | { type: 'error'; id?: number; code: string; message: string }

interface Subscription {
  id: number
  request: TagValuesSubscriptionRequest
  handlers: TagValuesSubscriptionHandlers
}

/** Where a socket gets its access token: the designer session or a runtime session. */
export interface TagValuesSocketSession {
  getToken: () => string | null
  /** Calls `listener` with the new token (null after sign-out); returns the unsubscribe function. */
  onTokenChange: (listener: (token: string | null) => void) => () => void
  refresh: () => Promise<unknown>
}

const designerSocketSession: TagValuesSocketSession = {
  getToken: () => useAuthStore.getState().accessToken,
  onTokenChange: (listener) => useAuthStore.subscribe((state) => listener(state.accessToken)),
  refresh: () => refreshSession(),
}

/** Path below the API base URL; must match the server's TAG_VALUES_WS_PATH. */
const SOCKET_PATH = '/tag-values/ws'
/** Close code the server uses for a missing, invalid or expired token. */
const CLOSE_UNAUTHORIZED = 4401
/** No `ready` within this time counts as a failed connection. */
const CONNECT_TIMEOUT_MS = 5_000
/** The connection stays open this long after the last subscription ended. */
const IDLE_CLOSE_MS = 10_000
const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 10_000]

/** ws(s):// URL of the tag value socket, next to the HTTP API. */
export function tagValuesSocketUrl(apiUrl = API_URL, location: Pick<Location, 'href'> = window.location) {
  const url = new URL(`${apiUrl.replace(/\/$/, '')}${SOCKET_PATH}`, location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

/**
 * One shared WebSocket for every live tag subscription of the app. The access
 * token is sent as the first message (never in the URL) and again whenever it
 * changes; an expired token is refreshed and the socket reconnects. While the
 * socket is down, `status` is `unavailable` so callers fall back to polling.
 */
export class TagValuesSocket {
  private socket: WebSocket | null = null
  private currentStatus: TagValuesSocketStatus = 'idle'
  private readonly statusListeners = new Set<() => void>()
  private readonly subscriptions = new Map<number, Subscription>()
  private nextId = 1
  private failures = 0
  private ready = false
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
  private connectTimer: ReturnType<typeof setTimeout> | undefined
  private idleTimer: ReturnType<typeof setTimeout> | undefined
  private unsubscribeAuth: (() => void) | null = null
  private sentToken: string | null = null

  constructor(
    private readonly url: () => string = () => tagValuesSocketUrl(),
    private readonly createSocket: (url: string) => WebSocket = (url) => new WebSocket(url),
    private readonly session: TagValuesSocketSession = designerSocketSession,
  ) {}

  get status(): TagValuesSocketStatus {
    return this.currentStatus
  }

  /** For useSyncExternalStore. */
  onStatus = (listener: () => void) => {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  getStatus = () => this.currentStatus

  /** Subscribes to live values; returns the unsubscribe function. */
  subscribe(request: TagValuesSubscriptionRequest, handlers: TagValuesSubscriptionHandlers): () => void {
    const subscription: Subscription = { id: this.nextId++, request, handlers }
    this.subscriptions.set(subscription.id, subscription)
    clearTimeout(this.idleTimer)
    if (this.ready) this.sendSubscription(subscription)
    else this.connect()
    return () => {
      if (!this.subscriptions.delete(subscription.id)) return
      if (this.ready) this.send({ type: 'unsubscribe', id: subscription.id })
      if (!this.subscriptions.size) {
        clearTimeout(this.idleTimer)
        this.idleTimer = setTimeout(() => this.shutdown(), IDLE_CLOSE_MS)
      }
    }
  }

  /** Closes the connection and forgets every subscription (e.g. tests, logout). */
  reset() {
    this.subscriptions.clear()
    this.shutdown()
  }

  private connect() {
    if (this.socket || this.reconnectTimer) return
    if (typeof WebSocket === 'undefined') {
      this.setStatus('unavailable')
      return
    }
    const token = this.session.getToken()
    if (!token) {
      // Not signed in (yet): callers poll, which handles the session.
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
    socket.onopen = () => this.sendToken(this.session.getToken())
    socket.onmessage = (event) => this.receive(event.data)
    socket.onclose = (event) => {
      if (this.socket !== socket) return
      this.closed(event.code)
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
      for (const subscription of this.subscriptions.values()) this.sendSubscription(subscription)
      return
    }
    const subscription = message.id === undefined ? undefined : this.subscriptions.get(message.id)
    if (!subscription) return
    if (message.type === 'snapshot') {
      subscription.handlers.onSnapshot({
        values: message.values,
        errors: message.errors,
        timestamp: message.timestamp,
        mode: subscription.request.mode,
      })
    } else if (message.type === 'delta') {
      subscription.handlers.onDelta({ values: message.values, errors: message.errors, timestamp: message.timestamp })
    } else if (message.type === 'error') {
      this.subscriptions.delete(subscription.id)
      subscription.handlers.onError({ code: message.code, message: message.message })
    }
  }

  private closed(code: number) {
    clearTimeout(this.connectTimer)
    this.socket = null
    this.ready = false
    this.sentToken = null
    if (!this.subscriptions.size) {
      this.shutdown()
      return
    }
    if (code === CLOSE_UNAUTHORIZED && this.failures === 0) {
      // Token expired or session rotated: refresh once, then reconnect at once.
      this.failures = 1
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = undefined
        this.session.refresh().then(
          () => this.connect(),
          () => this.fail(),
        )
      }, 0)
      return
    }
    this.fail()
  }

  /** Falls back to polling and retries with a growing delay. */
  private fail() {
    this.setStatus('unavailable')
    if (!this.subscriptions.size || this.reconnectTimer) return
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

  /** Sends a new access token as soon as the app gets one; logout closes the socket. */
  private watchToken() {
    if (this.unsubscribeAuth) return
    this.unsubscribeAuth = this.session.onTokenChange((token) => {
      if (!token) {
        if (this.socket) this.socket.close(1000)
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

  private sendSubscription({ id, request }: Subscription) {
    this.send({
      type: 'subscribe',
      id,
      projectId: request.projectId,
      tagIds: request.tagIds,
      mode: request.mode,
      consumer: request.consumer,
    })
  }

  private send(message: Record<string, unknown>) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private setStatus(status: TagValuesSocketStatus) {
    if (status === this.currentStatus) return
    this.currentStatus = status
    for (const listener of this.statusListeners) listener()
  }
}

/** The app's shared tag value socket. */
export const tagValuesSocket = new TagValuesSocket()
