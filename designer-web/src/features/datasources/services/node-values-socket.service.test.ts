import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAuthStore, useAuthStore } from '@/providers/auth/authStore'
import { refreshSession } from '@/services/api'
import { NodeValuesSocket, nodeValuesSocketUrl } from './node-values-socket.service'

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

const reading = (nodeId: string, value: number) => ({
  nodeId,
  value,
  quality: 'Good',
  timestamp: '2026-10-03T00:00:00.000Z',
})

function signIn(token = 'token-1') {
  useAuthStore.getState().setSession({ accessToken: token, user: { id: 'u1', username: 'eng' } } as never)
}

describe('NodeValuesSocket', () => {
  let socket: NodeValuesSocket
  const last = () => FakeSocket.instances.at(-1)!

  beforeEach(() => {
    vi.useFakeTimers()
    FakeSocket.instances = []
    resetAuthStore()
    signIn()
    socket = new NodeValuesSocket(
      () => 'ws://localhost/api/datasource-nodes/ws',
      (url) => new FakeSocket(url) as unknown as WebSocket,
    )
  })

  afterEach(() => {
    socket.reset()
    vi.useRealTimers()
  })

  it('uses its own path next to the API, separate from the tag socket', () => {
    expect(nodeValuesSocketUrl('/api', { href: 'https://hmi.example/designer/1' })).toBe(
      'wss://hmi.example/api/datasource-nodes/ws',
    )
  })

  it('authenticates first, then watches and delivers pushed values', () => {
    const onValues = vi.fn()
    socket.watch('p1', 'ds-1', ['n1', 'n2'], { onValues, onError: vi.fn() })
    expect(socket.getStatus()).toBe('connecting')
    last().open()
    expect(last().sent).toEqual([{ type: 'auth', token: 'token-1' }])
    last().receive({ type: 'ready' })
    expect(socket.getStatus()).toBe('open')
    expect(last().sent[1]).toEqual({
      type: 'watch',
      id: 1,
      projectId: 'p1',
      datasourceId: 'ds-1',
      nodeIds: ['n1', 'n2'],
    })

    last().receive({ type: 'values', id: 1, values: [reading('n1', 5)] })
    expect(onValues).toHaveBeenCalledWith([reading('n1', 5)])
  })

  it('replaces the watch on the same connection and drops values of the old one', () => {
    const first = vi.fn()
    const second = vi.fn()
    socket.watch('p1', 'ds-1', ['n1'], { onValues: first, onError: vi.fn() })
    last().open()
    last().receive({ type: 'ready' })
    socket.watch('p1', 'ds-1', ['n2'], { onValues: second, onError: vi.fn() })
    expect(FakeSocket.instances).toHaveLength(1)
    expect(last().sent.at(-1)).toEqual({ type: 'watch', id: 2, projectId: 'p1', datasourceId: 'ds-1', nodeIds: ['n2'] })

    last().receive({ type: 'values', id: 1, values: [reading('n1', 1)] })
    last().receive({ type: 'values', id: 2, values: [reading('n2', 2)] })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledWith([reading('n2', 2)])
  })

  it('unwatches on stop and closes the idle connection later', () => {
    const stop = socket.watch('p1', 'ds-1', ['n1'], { onValues: vi.fn(), onError: vi.fn() })
    last().open()
    last().receive({ type: 'ready' })
    stop()
    expect(last().sent.at(-1)).toEqual({ type: 'unwatch' })
    vi.advanceTimersByTime(10_000)
    expect(last().readyState).toBe(WebSocket.CLOSED)
    expect(socket.getStatus()).toBe('idle')
  })

  it('refreshes an expired token once and reconnects with the new one', async () => {
    vi.mocked(refreshSession).mockImplementation(() => {
      signIn('token-2')
      return Promise.resolve() as never
    })
    socket.watch('p1', 'ds-1', ['n1'], { onValues: vi.fn(), onError: vi.fn() })
    last().open()
    last().close(4401)
    await vi.advanceTimersByTimeAsync(0)
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(FakeSocket.instances).toHaveLength(2)
    last().open()
    expect(last().sent).toEqual([{ type: 'auth', token: 'token-2' }])
  })

  it('stays unavailable without reconnecting when the user may not browse connections', () => {
    socket.watch('p1', 'ds-1', ['n1'], { onValues: vi.fn(), onError: vi.fn() })
    last().open()
    last().close(4403)
    expect(socket.getStatus()).toBe('unavailable')
    vi.advanceTimersByTime(30_000)
    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('reports watch errors and falls back to unavailable while the socket is down', () => {
    const onError = vi.fn()
    socket.watch('p1', 'ds-1', ['n1'], { onValues: vi.fn(), onError })
    last().open()
    last().receive({ type: 'ready' })
    last().receive({ type: 'error', id: 1, code: 'NOT_FOUND', message: 'Datasource not found' })
    expect(onError).toHaveBeenCalledWith({ code: 'NOT_FOUND', message: 'Datasource not found' })

    last().close(1006)
    expect(socket.getStatus()).toBe('unavailable')
    vi.advanceTimersByTime(2_000)
    expect(FakeSocket.instances).toHaveLength(2)
  })
})
