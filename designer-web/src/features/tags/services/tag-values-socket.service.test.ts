import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { refreshSession } from '@/services/api'
import { TagValuesSocket, tagValuesSocketUrl } from './tag-values-socket.service'

vi.mock('@/services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/api')>()),
  refreshSession: vi.fn(),
}))

/** Minimal WebSocket stand-in driven by the test. */
class FakeSocket {
  static instances: FakeSocket[] = []
  readyState: number = WebSocket.CONNECTING
  sent: Array<Record<string, unknown>> = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: { code: number }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(readonly url: string) {
    FakeSocket.instances.push(this)
  }

  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>)
  }

  close(code = 1006) {
    this.readyState = WebSocket.CLOSED
    this.onclose?.({ code })
  }

  open() {
    this.readyState = WebSocket.OPEN
    this.onopen?.()
  }

  receive(message: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
}

const request = { projectId: 'p1', tagIds: ['t1'], mode: 'live' as const, consumer: 'runtime' as const }
const reading = { value: 1, quality: 'Good', timestamp: '2026-10-01T00:00:00.000Z', datasourceId: 'd1' }

function signIn(token = 'token-1') {
  useAuthStore.getState().setSession({
    accessToken: token,
    user: { id: 'u1', username: 'op' },
  } as never)
}

function handlers() {
  return { onSnapshot: vi.fn(), onDelta: vi.fn(), onError: vi.fn() }
}

describe('TagValuesSocket', () => {
  let socket: TagValuesSocket

  beforeEach(() => {
    vi.useFakeTimers()
    FakeSocket.instances = []
    resetAuthStore()
    signIn()
    socket = new TagValuesSocket(
      () => 'ws://localhost/api/tag-values/ws',
      (url) => new FakeSocket(url) as unknown as WebSocket,
    )
  })

  afterEach(() => {
    socket.reset()
    vi.useRealTimers()
  })

  it('builds the socket URL next to the API', () => {
    expect(tagValuesSocketUrl('/api', { href: 'https://hmi.example/runtime/1' })).toBe(
      'wss://hmi.example/api/tag-values/ws',
    )
    expect(tagValuesSocketUrl('http://10.0.0.5:3000/api', { href: 'http://x/' })).toBe(
      'ws://10.0.0.5:3000/api/tag-values/ws',
    )
  })

  it('authenticates with a message, not the URL, then subscribes', () => {
    socket.subscribe(request, handlers())
    const [fake] = FakeSocket.instances
    expect(fake.url).not.toContain('token')
    expect(socket.status).toBe('connecting')

    fake.open()
    expect(fake.sent).toEqual([{ type: 'auth', token: 'token-1' }])

    fake.receive({ type: 'ready' })
    expect(socket.status).toBe('open')
    expect(fake.sent[1]).toEqual({ type: 'subscribe', id: 1, ...request })
  })

  it('routes snapshots, deltas and errors to their subscription', () => {
    const first = handlers()
    const second = handlers()
    socket.subscribe(request, first)
    socket.subscribe({ ...request, tagIds: ['t2'] }, second)
    const [fake] = FakeSocket.instances
    fake.open()
    fake.receive({ type: 'ready' })

    fake.receive({ type: 'snapshot', id: 1, values: { t1: reading }, errors: [], timestamp: 'a' })
    fake.receive({ type: 'delta', id: 2, values: { t2: reading }, timestamp: 'b' })
    fake.receive({ type: 'error', id: 2, code: 'FORBIDDEN', message: 'no' })

    expect(first.onSnapshot).toHaveBeenCalledWith({ values: { t1: reading }, errors: [], timestamp: 'a', mode: 'live' })
    expect(second.onDelta).toHaveBeenCalledWith({ values: { t2: reading }, errors: undefined, timestamp: 'b' })
    expect(second.onError).toHaveBeenCalledWith({ code: 'FORBIDDEN', message: 'no' })
    expect(first.onDelta).not.toHaveBeenCalled()
  })

  it('reports unavailable when the connection drops and resubscribes after reconnecting', () => {
    socket.subscribe(request, handlers())
    const [first] = FakeSocket.instances
    first.open()
    first.receive({ type: 'ready' })

    first.close(1006)
    expect(socket.status).toBe('unavailable')

    vi.advanceTimersByTime(2_000)
    const second = FakeSocket.instances[1]
    second.open()
    second.receive({ type: 'ready' })
    expect(socket.status).toBe('open')
    expect(second.sent).toEqual([
      { type: 'auth', token: 'token-1' },
      { type: 'subscribe', id: 1, ...request },
    ])
  })

  it('refreshes an expired token and reconnects', async () => {
    vi.mocked(refreshSession).mockImplementation(async () => {
      signIn('token-2')
      return {} as never
    })
    socket.subscribe(request, handlers())
    const [first] = FakeSocket.instances
    first.open()
    first.receive({ type: 'ready' })

    first.close(4401)
    await vi.advanceTimersByTimeAsync(0)

    expect(refreshSession).toHaveBeenCalledTimes(1)
    const second = FakeSocket.instances[1]
    second.open()
    expect(second.sent[0]).toEqual({ type: 'auth', token: 'token-2' })
  })

  it('sends a new token on the open connection when the session is refreshed elsewhere', () => {
    socket.subscribe(request, handlers())
    const [fake] = FakeSocket.instances
    fake.open()
    fake.receive({ type: 'ready' })

    signIn('token-3')

    expect(fake.sent.at(-1)).toEqual({ type: 'auth', token: 'token-3' })
  })

  it('unsubscribes and closes the idle connection after a while', () => {
    const unsubscribe = socket.subscribe(request, handlers())
    const [fake] = FakeSocket.instances
    fake.open()
    fake.receive({ type: 'ready' })

    unsubscribe()
    expect(fake.sent.at(-1)).toEqual({ type: 'unsubscribe', id: 1 })
    vi.advanceTimersByTime(10_000)
    expect(fake.readyState).toBe(WebSocket.CLOSED)
    expect(socket.status).toBe('idle')
  })

  it('is unavailable without a session, so callers poll', () => {
    resetAuthStore()
    socket.subscribe(request, handlers())
    expect(FakeSocket.instances).toHaveLength(0)
    expect(socket.status).toBe('unavailable')
  })
})
