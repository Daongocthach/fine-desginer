import { PerspectiveCamera, Vector3 } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KeyboardWalk } from './model-3d-navigation'

function setup() {
  const element = document.createElement('canvas')
  const handlers = { start: vi.fn(), stop: vi.fn() }
  const walk = new KeyboardWalk(element, handlers)
  const camera = new PerspectiveCamera()
  camera.position.set(0, 1, 5)
  camera.lookAt(0, 1, 0)
  const press = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) =>
    element.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init }))
  return { element, handlers, walk, camera, press }
}

/** Runs two frames 50 ms apart (the first only starts the clock). */
function walkFrames(walk: KeyboardWalk, camera: PerspectiveCamera, target: Vector3) {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
  walk.step(camera, target, 1)
  now.mockReturnValue(1050)
  return walk.step(camera, target, 1)
}

describe('KeyboardWalk', () => {
  afterEach(() => vi.restoreAllMocks())

  it('walks forward on the ground and moves the orbit target along', () => {
    const { walk, camera, press, handlers } = setup()
    const target = new Vector3(0, 1, 0)
    press('keydown', 'KeyW')
    expect(handlers.start).toHaveBeenCalledOnce()
    expect(walkFrames(walk, camera, target)).toBe(true)
    expect(camera.position.z).toBeCloseTo(5 - 0.8 * 0.05)
    expect(camera.position.y).toBeCloseTo(1)
    expect(target.z).toBeCloseTo(-0.8 * 0.05)
    press('keyup', 'KeyW')
    expect(handlers.stop).toHaveBeenCalledOnce()
    expect(walk.step(camera, target, 1)).toBe(false)
  })

  it('strafes right with D, rises with E and runs with Shift', () => {
    const { walk, camera, press } = setup()
    press('keydown', 'KeyD', { shiftKey: true })
    walkFrames(walk, camera, new Vector3())
    expect(camera.position.x).toBeCloseTo(0.8 * 3 * 0.05)
    press('keyup', 'KeyD')
    press('keydown', 'KeyE')
    walkFrames(walk, camera, new Vector3())
    expect(camera.position.y).toBeCloseTo(1 + 0.8 * 0.05)
  })

  it('leaves Ctrl/Cmd shortcuts alone and stops when focus is lost', () => {
    const { walk, element, press, handlers } = setup()
    press('keydown', 'KeyS', { metaKey: true })
    expect(walk.walking).toBe(false)
    press('keydown', 'KeyA')
    element.dispatchEvent(new FocusEvent('blur'))
    expect(walk.walking).toBe(false)
    expect(handlers.stop).toHaveBeenCalledOnce()
  })
})
