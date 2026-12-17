import type { Model3DViewportHandle } from '../components/model-3d/Model3DViewport'

export type Focus3DCommand =
  { view: 'home'; duration?: number } | { partKey: string; distance?: number; duration?: number }

export type Model3DFocusHandle = Pick<Model3DViewportHandle, 'focus' | 'home'>

const MAX_PENDING_PER_WIDGET = 20

interface RegistryEntry {
  handle: Model3DFocusHandle
}

/**
 * Runtime registry of mounted MODEL_3D viewport handles keyed by widget id.
 * FOCUS_3D commands issued before a target widget mounts or finishes loading
 * its 3D model are queued and executed once it reports ready (in either
 * order: handle then readiness, or readiness then handle).
 */
export class Model3DRuntimeRegistry {
  private readonly entries = new Map<string, RegistryEntry>()
  private readonly readyIds = new Set<string>()
  private readonly pending = new Map<string, Focus3DCommand[]>()

  register(widgetId: string, handle: Model3DFocusHandle | null) {
    if (!handle) {
      // The scene is gone: its model is not ready until the next scene reports it.
      this.entries.delete(widgetId)
      this.readyIds.delete(widgetId)
      return
    }
    this.entries.set(widgetId, { handle })
    if (this.readyIds.has(widgetId)) this.flush(widgetId, handle)
  }

  setReady(widgetId: string, ready: boolean) {
    if (!ready) {
      this.readyIds.delete(widgetId)
      return
    }
    this.readyIds.add(widgetId)
    const entry = this.entries.get(widgetId)
    if (entry) this.flush(widgetId, entry.handle)
  }

  unregister(widgetId: string) {
    this.entries.delete(widgetId)
    this.readyIds.delete(widgetId)
    this.pending.delete(widgetId)
  }

  focus(widgetId: string, command: Focus3DCommand) {
    const entry = this.entries.get(widgetId)
    if (entry && this.readyIds.has(widgetId)) {
      runCommand(entry.handle, command)
      return
    }
    const queue = this.pending.get(widgetId) ?? []
    if (queue.length >= MAX_PENDING_PER_WIDGET) queue.shift()
    queue.push(command)
    this.pending.set(widgetId, queue)
  }

  private flush(widgetId: string, handle: Model3DFocusHandle) {
    const queue = this.pending.get(widgetId)
    if (!queue?.length) return
    this.pending.delete(widgetId)
    for (const command of queue) runCommand(handle, command)
  }
}

function runCommand(handle: Model3DFocusHandle, command: Focus3DCommand) {
  if ('view' in command) {
    handle.home({ animate: true, duration: command.duration })
    return
  }
  handle.focus(command.partKey, { animate: true, duration: command.duration, distance: command.distance, mark: true })
}
