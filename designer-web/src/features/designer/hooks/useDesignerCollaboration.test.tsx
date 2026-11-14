import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { createTestQueryClient } from '@/test/render'
import type {
  CollaborationHandlers,
  CollaborationSaved,
  ScreenCollaborationSocket,
} from '../services/screen-collaboration-socket.service'
import { useCollaborationStore } from '../stores/collaboration.store'
import { DesignerProvider, useDesignerStoreApi } from '../stores/designer.store'
import type { DesignChanges, ProjectChangeScope } from '../types'
import { COLLAB_CHANGES_FLUSH_MS, PROJECT_CHANGES_FLUSH_MS, useDesignerCollaboration } from './useDesignerCollaboration'

const widget: DesignerWidget = {
  id: 'w1',
  type: 'TEXT',
  name: 'Label',
  x: 10,
  y: 10,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: { text: 'Hi' },
}

/** In-memory stand-in for the server: relays in the order it received, then acknowledges. */
class FakeServer {
  readonly sockets = new Set<FakeSocket>()
  private queue: Array<() => void> = []
  private nextPeer = 1

  enqueue(task: () => void) {
    this.queue.push(task)
  }

  /** Delivers everything queued (like the network catching up). */
  deliver() {
    while (this.queue.length) this.queue.shift()!()
  }

  join(socket: FakeSocket) {
    socket.peerId = `peer-${this.nextPeer++}`
    const others = [...this.sockets]
    this.sockets.add(socket)
    socket.handlers!.onJoined({
      peerId: socket.peerId,
      canEdit: true,
      peers: others.map((other) => other.peer()),
    })
    for (const other of others) other.handlers!.onPeerJoined(socket.peer())
  }

  leave(socket: FakeSocket) {
    this.sockets.delete(socket)
    for (const other of this.sockets) other.handlers!.onPeerLeft(socket.peerId)
  }

  saved(saved: CollaborationSaved) {
    for (const socket of this.sockets) socket.handlers!.onSaved(saved)
  }

  projectChanged(scope: ProjectChangeScope, screenId: string | null = null) {
    for (const socket of this.sockets) socket.handlers!.onProjectChanged(scope, screenId)
  }
}

class FakeSocket {
  handlers?: CollaborationHandlers
  peerId = ''
  locale: string | null = null
  private seq = 1

  constructor(private readonly server: FakeServer) {}

  peer() {
    return {
      peerId: this.peerId,
      userId: this.peerId,
      username: this.peerId,
      displayName: null,
      locale: this.locale,
      canEdit: true,
    }
  }

  join(_screenId: string, locale: string | null, handlers: CollaborationHandlers) {
    this.locale = locale
    this.handlers = handlers
    this.server.join(this)
    return () => this.server.leave(this)
  }

  isJoined() {
    return this.server.sockets.has(this)
  }

  setLocale(locale: string | null) {
    this.locale = locale
  }

  sendCursor() {}
  sendSelection() {}

  sendChanges(changes: DesignChanges) {
    const seq = this.seq++
    const copy = structuredClone(changes)
    this.server.enqueue(() => {
      for (const other of this.server.sockets)
        if (other !== this) other.handlers!.onChanges(this.peerId, structuredClone(copy), this.locale)
      this.handlers?.onAck(seq)
    })
    return seq
  }
}

function renderEditor(server: FakeServer, locale = 'vi', onAgentSaved?: (designVersion: number) => boolean) {
  const socket = new FakeSocket(server)
  const queryClient = createTestQueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DesignerProvider
        initial={{
          screen: { id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 1 },
          widgets: [widget],
        }}
      >
        {children}
      </DesignerProvider>
    </QueryClientProvider>
  )
  const hook = renderHook(
    () => ({
      collaboration: useDesignerCollaboration(
        'screen-1',
        locale,
        socket as unknown as ScreenCollaborationSocket,
        onAgentSaved,
      ),
      store: useDesignerStoreApi(),
    }),
    { wrapper },
  )
  return { ...hook, socket, invalidate, state: () => hook.result.current.store.getState() }
}

/** Lets the change timers fire and the fake server relay. */
function sync(server: FakeServer) {
  act(() => {
    vi.advanceTimersByTime(COLLAB_CHANGES_FLUSH_MS)
    server.deliver()
  })
}

describe('useDesignerCollaboration', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useCollaborationStore.getState().reset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows edits of another editor without an undo step or a save, and undo keeps them', () => {
    const server = new FakeServer()
    const a = renderEditor(server)
    const b = renderEditor(server)

    act(() => b.state().actions.updateWidget('w1', { y: 99 }))
    sync(server)
    act(() => a.state().actions.updateWidget('w1', { x: 70 }))
    sync(server)

    expect(b.state().widgets[0]).toMatchObject({ x: 70, y: 99 })
    expect(a.state().widgets[0]).toMatchObject({ x: 70, y: 99 })
    // B did not make the move: it is not B's undo step and B does not save it.
    expect(b.state().past).toHaveLength(1)
    expect(b.state().documentRevision).toBe(1)
    // Undoing B's own edit leaves A's move in place.
    act(() => b.state().actions.undo())
    expect(b.state().widgets[0]).toMatchObject({ x: 70, y: 10 })
    sync(server)
    expect(a.state().widgets[0]).toMatchObject({ x: 70, y: 10 })
  })

  it('converges on the change the server relayed last when two editors change the same field', () => {
    const server = new FakeServer()
    const a = renderEditor(server)
    const b = renderEditor(server)

    act(() => a.state().actions.updateWidget('w1', { x: 100 }))
    act(() => vi.advanceTimersByTime(COLLAB_CHANGES_FLUSH_MS))
    act(() => b.state().actions.updateWidget('w1', { x: 200 }))
    sync(server)

    expect(a.state().widgets[0].x).toBe(200)
    expect(b.state().widgets[0].x).toBe(200)
  })

  it('ignores changes made in another language', () => {
    const server = new FakeServer()
    const a = renderEditor(server, 'en')
    const b = renderEditor(server, 'vi')
    act(() => a.state().actions.updateWidgetConfig('w1', { text: 'Hello' }))
    sync(server)
    expect(b.state().widgets[0].config.text).toBe('Hi')
  })

  it('lets the editor load AI saves itself, and reloads when it does not', () => {
    const server = new FakeServer()
    const onAgentSaved = vi.fn((version: number) => version === 2)
    const me = renderEditor(server, 'vi', onAgentSaved)

    me.invalidate.mockClear()
    act(() => server.saved({ designVersion: 2, locale: 'vi', clientId: null, source: 'agent' }))
    expect(onAgentSaved).toHaveBeenCalledWith(2)
    expect(me.invalidate).not.toHaveBeenCalled()

    // Declined (e.g. unsaved edits): the usual reload path.
    act(() => server.saved({ designVersion: 3, locale: 'vi', clientId: null, source: 'agent' }))
    expect(me.invalidate).toHaveBeenCalled()
    // Other saves never reach the callback.
    onAgentSaved.mockClear()
    act(() => server.saved({ designVersion: 4, locale: 'vi', clientId: null }))
    expect(onAgentSaved).not.toHaveBeenCalled()
  })

  it('adopts versions saved by collaborators it follows, and reloads for the others', async () => {
    const server = new FakeServer()
    const early = renderEditor(server)
    const me = renderEditor(server)
    const late = renderEditor(server)

    // A peer that joined later only edits what this editor sees.
    act(() => server.saved({ designVersion: 2, locale: 'vi', clientId: late.socket.peerId }))
    expect(me.state().serverVersion).toBe(2)

    // A peer that was editing before this editor joined: its first save may
    // hold changes this editor never received, so the screen is refetched.
    me.invalidate.mockClear()
    act(() => server.saved({ designVersion: 3, locale: 'vi', clientId: early.socket.peerId }))
    expect(me.state().serverVersion).toBe(2)
    expect(me.invalidate).toHaveBeenCalled()
    // A save without a peer (AI apply, translation table) also refetches.
    act(() => server.saved({ designVersion: 4, locale: 'vi', clientId: null }))
    expect(me.state().serverVersion).toBe(2)

    // Versions 3 and 4 are not explained by relayed changes: a rejected save stays a conflict.
    const conflict = me.result.current.collaboration.resolveConflict(2)
    await act(async () => {
      vi.advanceTimersByTime(1_000)
    })
    await expect(conflict).resolves.toBe(false)
  })

  it('repeats a rejected save on top of a collaborator version it already shows', async () => {
    const server = new FakeServer()
    const me = renderEditor(server)
    const other = renderEditor(server)
    act(() => me.state().actions.updateWidget('w1', { x: 1 }))
    const resolved = me.result.current.collaboration.resolveConflict(1)
    // The `saved` notice arrives after the rejected save.
    act(() => server.saved({ designVersion: 2, locale: 'vi', clientId: other.socket.peerId }))
    await act(async () => {
      vi.advanceTimersByTime(1_000)
    })
    await expect(resolved).resolves.toBe(true)
    expect(me.state().serverVersion).toBe(2)
  })

  it('saves the changes of a collaborator who left before saving them', () => {
    const server = new FakeServer()
    const me = renderEditor(server)
    const other = renderEditor(server)
    act(() => other.state().actions.updateWidget('w1', { x: 33 }))
    sync(server)
    expect(me.state().saveState).toBe('idle')
    act(() => other.unmount())
    expect(me.state().saveState).toBe('dirty')
    expect(me.result.current.collaboration.clientId()).toBe(me.socket.peerId)
  })

  it('re-applies unsaved relayed changes on top of a design loaded from the server', () => {
    const server = new FakeServer()
    const me = renderEditor(server)
    const other = renderEditor(server)
    act(() => other.state().actions.updateWidget('w1', { x: 33 }))
    sync(server)
    // e.g. reloaded after an AI apply; the stored design predates the relayed move.
    act(() =>
      me
        .state()
        .actions.load({ id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 2 }, [
          { ...widget, y: 77 },
        ]),
    )
    expect(me.state().widgets[0]).toMatchObject({ x: 33, y: 77 })
    // Once the author saved it, a later load is taken as is.
    act(() => server.saved({ designVersion: 3, locale: 'vi', clientId: other.socket.peerId }))
    act(() =>
      me
        .state()
        .actions.load({ id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 3 }, [
          { ...widget, x: 34 },
        ]),
    )
    expect(me.state().widgets[0].x).toBe(34)
  })

  it('does not relay a design loaded from the server', () => {
    const server = new FakeServer()
    const a = renderEditor(server)
    const b = renderEditor(server)
    act(() =>
      a
        .state()
        .actions.load({ id: 'screen-1', projectId: 'project-1', width: 800, height: 600, designVersion: 5 }, [
          { ...widget, x: 500 },
        ]),
    )
    sync(server)
    expect(b.state().widgets[0].x).toBe(10)
  })

  it('refetches project data another user changed, once per burst', () => {
    const server = new FakeServer()
    const me = renderEditor(server)
    me.invalidate.mockClear()
    act(() => {
      server.projectChanged('tags')
      server.projectChanged('tags')
      server.projectChanged('screens', 'screen-2')
    })
    expect(me.invalidate).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(PROJECT_CHANGES_FLUSH_MS))
    const keys = me.invalidate.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey))
    expect(keys.filter((key) => key === JSON.stringify(['tags', 'project', 'project-1']))).toHaveLength(1)
    expect(keys).toContain(JSON.stringify(['screens', 'project', 'project-1']))
    expect(keys).toContain(JSON.stringify(['screens', 'detail', 'screen-2']))
  })
})
