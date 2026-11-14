import { useAuthStore } from '@/providers/auth/authStore'
import { API_URL, refreshSession } from '@/services/api'
import type {
  CollaborationPeer,
  CollaborationStatus,
  DesignChanges,
  ProjectChangeScope,
} from '../types/collaboration.types'

export interface CollaborationJoined {
  peerId: string
  canEdit: boolean
  peers: CollaborationPeer[]
}

export interface CollaborationSaved {
  designVersion: number
  locale: string
  /** Peer that saved, when it sent its id. */
  clientId: string | null
  /** `agent` when the AI designer or an MCP client saved. */
  source?: 'agent' | null
}

export interface CollaborationHandlers {
  /** Entered the room (again after every reconnect, with a new peer id). */
  onJoined: (joined: CollaborationJoined) => void
  onPeerJoined: (peer: CollaborationPeer) => void
  onPeerUpdated: (peer: CollaborationPeer) => void
  onPeerLeft: (peerId: string) => void
  onCursor: (peerId: string, cursor: { x: number; y: number } | null) => void
  onSelection: (peerId: string, ids: string[]) => void
  onChanges: (peerId: string, changes: DesignChanges, locale: string | null) => void
  /** The server relayed the local changes sent with `clientSeq` (and every earlier one). */
  onAck: (clientSeq: number) => void
  onSaved: (saved: CollaborationSaved) => void
  /** Another user changed project data (screens, tags, symbols, …); refetch that part. */
  onProjectChanged: (scope: ProjectChangeScope, screenId: string | null) => void
  /** The room was left involuntarily (connection lost, access removed). */
  onDisconnected: () => void
}

type ServerMessage =
  | { type: 'ready' }
  | ({ type: 'joined'; screenId: string } & CollaborationJoined)
  | { type: 'peer-joined'; peer: CollaborationPeer }
  | { type: 'peer-updated'; peer: CollaborationPeer }
  | { type: 'peer-left'; peerId: string }
  | { type: 'cursor'; peerId: string; x: number | null; y: number | null }
  | { type: 'selection'; peerId: string; ids: string[] }
  | ({ type: 'changes'; peerId: string; locale: string | null } & DesignChanges)
  | { type: 'ack'; clientSeq: number }
  | ({ type: 'saved' } & CollaborationSaved)
  | { type: 'project-changed'; scope: ProjectChangeScope; screenId: string | null }
  | { type: 'error'; code: string; message: string }

/** Path below the API base URL; must match the server's SCREEN_COLLAB_WS_PATH. */
const SOCKET_PATH = '/screens/collaboration/ws'
const CLOSE_UNAUTHORIZED = 4401
const CONNECT_TIMEOUT_MS = 5_000
const RECONNECT_DELAYS_MS = [1_000, 2_000, 5_000, 10_000]

export function collaborationSocketUrl(apiUrl = API_URL, location: Pick<Location, 'href'> = window.location) {
  const url = new URL(`${apiUrl.replace(/\/$/, '')}${SOCKET_PATH}`, location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

interface Session {
  screenId: string
  locale: string | null
  handlers: CollaborationHandlers
}

/**
 * WebSocket of real-time collaboration on one screen (cursors, selections and
 * document changes of the other editors). One screen at a time: `join`
 * replaces the previous session. The access token is sent as the first
 * message (never in the URL) and again when it changes; the room is joined
 * again after every reconnect.
 */
export class ScreenCollaborationSocket {
  private socket: WebSocket | null = null
  private currentStatus: CollaborationStatus = 'idle'
  private readonly statusListeners = new Set<() => void>()
  private session: Session | null = null
  private joined = false
  private ready = false
  private failures = 0
  private nextSeq = 1
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
  private connectTimer: ReturnType<typeof setTimeout> | undefined
  private unsubscribeAuth: (() => void) | null = null
  private sentToken: string | null = null

  constructor(
    private readonly url: () => string = () => collaborationSocketUrl(),
    private readonly createSocket: (url: string) => WebSocket = (url) => new WebSocket(url),
  ) {}

  onStatus = (listener: () => void) => {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  getStatus = () => this.currentStatus

  /** True while in the room: sent cursors, selections and changes reach the other peers. */
  isJoined() {
    return this.joined
  }

  /** Joins the room of `screenId`; returns the leave function. */
  join(screenId: string, locale: string | null, handlers: CollaborationHandlers): () => void {
    const session: Session = { screenId, locale, handlers }
    this.session = session
    this.joined = false
    if (this.ready) this.sendJoin(session)
    else this.connect()
    return () => {
      if (this.session !== session) return
      this.session = null
      this.joined = false
      this.shutdown()
    }
  }

  setLocale(locale: string | null) {
    if (!this.session || this.session.locale === locale) return
    this.session.locale = locale
    if (this.joined) this.send({ type: 'locale', locale })
  }

  sendCursor(cursor: { x: number; y: number } | null) {
    if (this.joined) this.send({ type: 'cursor', x: cursor?.x ?? null, y: cursor?.y ?? null })
  }

  sendSelection(ids: string[]) {
    if (this.joined) this.send({ type: 'selection', ids })
  }

  /** Sends local document changes; returns their sequence number, or null when not in the room. */
  sendChanges(changes: DesignChanges): number | null {
    if (!this.joined || !this.session) return null
    const clientSeq = this.nextSeq++
    this.send({ type: 'changes', clientSeq, locale: this.session.locale, ...changes })
    return clientSeq
  }

  /** Closes the connection and forgets the session (tests, logout). */
  reset() {
    this.session = null
    this.shutdown()
  }

  private connect() {
    if (this.socket || this.reconnectTimer) return
    if (typeof WebSocket === 'undefined') {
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
      if (this.session) this.sendJoin(this.session)
      return
    }
    const session = this.session
    if (!session) return
    const handlers = session.handlers
    switch (message.type) {
      case 'joined':
        if (message.screenId !== session.screenId) return
        this.joined = true
        this.setStatus('open')
        handlers.onJoined({ peerId: message.peerId, canEdit: message.canEdit, peers: message.peers })
        return
      case 'error':
        // Refused join (no access): stop trying; the editor keeps working alone.
        // A refused join or removed membership: stay out of the room; the editor keeps working alone.
        if ((!this.joined && message.code === 'FORBIDDEN') || message.code === 'ACCESS_REVOKED') {
          const wasJoined = this.joined
          this.joined = false
          this.setStatus('unavailable')
          if (wasJoined) handlers.onDisconnected()
        }
        return
    }
    if (!this.joined) return
    switch (message.type) {
      case 'peer-joined':
        handlers.onPeerJoined(message.peer)
        return
      case 'peer-updated':
        handlers.onPeerUpdated(message.peer)
        return
      case 'peer-left':
        handlers.onPeerLeft(message.peerId)
        return
      case 'cursor':
        handlers.onCursor(
          message.peerId,
          message.x === null || message.y === null ? null : { x: message.x, y: message.y },
        )
        return
      case 'selection':
        handlers.onSelection(message.peerId, message.ids)
        return
      case 'changes': {
        const { peerId, locale, add, patches, remove, screen } = message
        handlers.onChanges(peerId, { add, patches, remove, screen }, locale)
        return
      }
      case 'ack':
        handlers.onAck(message.clientSeq)
        return
      case 'saved':
        handlers.onSaved({
          designVersion: message.designVersion,
          locale: message.locale,
          clientId: message.clientId,
          source: message.source ?? null,
        })
        return
      case 'project-changed':
        handlers.onProjectChanged(message.scope, message.screenId)
        return
    }
  }

  private closed(code: number) {
    clearTimeout(this.connectTimer)
    this.socket = null
    this.ready = false
    this.sentToken = null
    const wasJoined = this.joined
    this.joined = false
    if (wasJoined) this.session?.handlers.onDisconnected()
    if (!this.session) {
      this.shutdown()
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
    if (!this.session || this.reconnectTimer) return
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
    clearTimeout(this.reconnectTimer)
    clearTimeout(this.connectTimer)
    this.reconnectTimer = undefined
    this.unsubscribeAuth?.()
    this.unsubscribeAuth = null
    const socket = this.socket
    this.socket = null
    this.ready = false
    this.joined = false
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

  private sendJoin({ screenId, locale }: Session) {
    this.send({ type: 'join', screenId, locale })
  }

  private send(message: Record<string, unknown>) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private setStatus(status: CollaborationStatus) {
    if (status === this.currentStatus) return
    this.currentStatus = status
    for (const listener of this.statusListeners) listener()
  }
}

/** The app's shared collaboration socket. */
export const screenCollaborationSocket = new ScreenCollaborationSocket()
