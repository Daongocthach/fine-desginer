import { describe, expect, it, vi } from 'vitest'
import { executeEventAction, type ActionContext } from './execute-action.utils'
import { Model3DRuntimeRegistry, type Model3DFocusHandle } from './model-3d-runtime-registry'

function mockHandle(): Model3DFocusHandle {
  return {
    focus: vi.fn(),
    home: vi.fn(),
  }
}

describe('Model3DRuntimeRegistry', () => {
  it('runs focus and home immediately once the target widget is registered and ready', () => {
    const registry = new Model3DRuntimeRegistry()
    const handle = mockHandle()
    registry.register('m1', handle)
    registry.setReady('m1', true)

    registry.focus('m1', { partKey: 'CNC46', distance: 1.5, duration: 500 })
    registry.focus('m1', { view: 'home', duration: 900 })

    expect(handle.focus).toHaveBeenCalledWith('CNC46', { animate: true, distance: 1.5, duration: 500, mark: true })
    expect(handle.home).toHaveBeenCalledWith({ animate: true, duration: 900 })
  })

  it('waits for a new scene to report ready again before focusing', () => {
    const registry = new Model3DRuntimeRegistry()
    const first = mockHandle()
    const second = mockHandle()
    registry.register('m1', first)
    registry.setReady('m1', true)
    registry.register('m1', null)
    registry.register('m1', second)

    registry.focus('m1', { partKey: 'CNC46' })
    expect(second.focus).not.toHaveBeenCalled()
    registry.setReady('m1', true)

    expect(first.focus).not.toHaveBeenCalled()
    expect(second.focus).toHaveBeenCalledWith('CNC46', expect.objectContaining({ animate: true, mark: true }))
  })

  it('flushes when readiness arrives before the handle', () => {
    const registry = new Model3DRuntimeRegistry()
    const handle = mockHandle()
    registry.setReady('m1', true)
    registry.focus('m1', { view: 'home' })
    registry.register('m1', handle)

    expect(handle.home).toHaveBeenCalledWith(expect.objectContaining({ animate: true }))
  })

  it('queues commands issued before mount/load and flushes them when ready', () => {
    const registry = new Model3DRuntimeRegistry()
    const handle = mockHandle()

    // Before widget mounts
    registry.focus('m1', { partKey: '442/0/1', distance: 1, duration: 700 })
    // Mounted, but model still loading
    registry.register('m1', handle)
    registry.focus('m1', { view: 'home', duration: 600 })
    expect(handle.focus).not.toHaveBeenCalled()
    expect(handle.home).not.toHaveBeenCalled()

    // Model finishes loading
    registry.setReady('m1', true)
    expect(handle.focus).toHaveBeenCalledWith('442/0/1', { animate: true, distance: 1, duration: 700, mark: true })
    expect(handle.home).toHaveBeenCalledWith({ animate: true, duration: 600 })
  })

  it('clears handle and pending queue on unregister', () => {
    const registry = new Model3DRuntimeRegistry()
    const handle = mockHandle()
    registry.focus('m1', { partKey: 'CNC46', distance: 1, duration: 700 })
    registry.unregister('m1')
    registry.register('m1', handle)
    registry.setReady('m1', true)
    expect(handle.focus).not.toHaveBeenCalled()
  })

  it('executes FOCUS_3D through executeEventAction into the registry handle', async () => {
    const registry = new Model3DRuntimeRegistry()
    const handle = mockHandle()
    const ctx: ActionContext = {
      host: null,
      source: 'Card · CLICK',
      onFocus3D: (widgetId, command) => registry.focus(widgetId, command),
    }

    await executeEventAction(
      { event: 'CLICK', action: 'FOCUS_3D', target: 'm1', config: { partKey: 'CNC46', distance: 1.2, duration: 800 } },
      'CLICK',
      {},
      ctx,
    )
    expect(handle.focus).not.toHaveBeenCalled()

    registry.register('m1', handle)
    registry.setReady('m1', true)
    expect(handle.focus).toHaveBeenCalledWith('CNC46', { animate: true, distance: 1.2, duration: 800, mark: true })
  })
})
