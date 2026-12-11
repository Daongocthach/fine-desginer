import { Group, OrthographicCamera, Vector3 } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ObjectDrag, snapValue, type ObjectDragHost } from './model-3d-object-drag'

function pointerEvent(
  type: string,
  init: {
    clientX?: number
    clientY?: number
    button?: number
    buttons?: number
    pointerId?: number
    shiftKey?: boolean
    altKey?: boolean
  } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: init.button ?? 0,
    buttons: init.buttons ?? 1,
    shiftKey: init.shiftKey ?? false,
    altKey: init.altKey ?? false,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 })
  return event
}

/**
 * Top-down orthographic camera looking down -Y at the XZ floor plane:
 * canvas is 100×100 px covering X ∈ [-5, 5], Z ∈ [-5, 5], so 10 px = 1 unit
 * (clientX 50 → x=0, clientX 60 → x=1; clientY 50 → z=0, clientY 60 → z=1).
 */
function setupDrag(options: { snapStep?: number; blocked?: boolean; adjust?: ObjectDragHost['adjust'] } = {}) {
  const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  camera.position.set(0, 10, 0)
  camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()

  const canvas = document.createElement('canvas')
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
  canvas.setPointerCapture = vi.fn()
  canvas.releasePointerCapture = vi.fn()

  const primary = new Group()
  primary.position.set(0, 0, 0)
  const follower = new Group()
  follower.position.set(2, 0, -1)

  const orbit = { enabled: true } as OrbitControls
  const grabbed = vi.fn()
  const changed = vi.fn()
  const commit = vi.fn()

  const drag = new ObjectDrag({
    camera,
    canvas,
    orbit,
    objectAt: () => ({ id: 'o1', root: primary, distance: 10 }),
    group: () => [primary, follower],
    blocked: () => options.blocked ?? false,
    snapStep: () => options.snapStep ?? 0.5,
    adjust: options.adjust,
    grabbed,
    changed,
    commit,
  })

  return { drag, canvas, primary, follower, orbit, grabbed, changed, commit }
}

describe('snapValue', () => {
  it('snaps numbers to the grid step and leaves values unchanged when step <= 0', () => {
    expect(snapValue(1.24, 0.5)).toBe(1)
    expect(snapValue(1.26, 0.5)).toBe(1.5)
    expect(snapValue(-0.76, 0.5)).toBe(-1)
    expect(snapValue(0.3, 0.1)).toBe(0.3)
    expect(snapValue(1.2345, 0)).toBe(1.2345)
    expect(snapValue(1.2345, -1)).toBe(1.2345)
  })
})

describe('ObjectDrag', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('ignores tiny presses below the drag slop and keeps orbit working', () => {
    const { drag, canvas, primary, orbit, grabbed, commit } = setupDrag()
    canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 50 }))
    expect(orbit.enabled).toBe(false)
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 52, clientY: 51 }))
    expect(drag.busy).toBe(false)
    expect(grabbed).not.toHaveBeenCalled()
    canvas.dispatchEvent(pointerEvent('pointerup', { clientX: 52, clientY: 51, buttons: 0 }))
    expect(orbit.enabled).toBe(true)
    expect(commit).not.toHaveBeenCalled()
    expect(primary.position.toArray()).toEqual([0, 0, 0])
    drag.dispose()
  })

  it('snaps dragged objects to the grid and moves the whole selected group', () => {
    const { drag, canvas, primary, follower, grabbed, changed, commit } = setupDrag({ snapStep: 0.5 })
    canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 50 }))
    // +13 px along X (+1.3 → snaps to 1.5), +8 px along Z (+0.8 → snaps to 1.0).
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 63, clientY: 58 }))
    expect(drag.busy).toBe(true)
    expect(grabbed).toHaveBeenCalledWith('o1')
    expect(primary.position.toArray()).toEqual([1.5, 0, 1])
    expect(follower.position.toArray()).toEqual([3.5, 0, 0])
    expect(changed).toHaveBeenCalled()
    canvas.dispatchEvent(pointerEvent('pointerup', { clientX: 63, clientY: 58, buttons: 0 }))
    expect(commit).toHaveBeenCalledWith([primary, follower])
    drag.dispose()
  })

  it('moves freely without grid snapping while Alt is held', () => {
    const adjust = vi.fn()
    const { drag, canvas, primary } = setupDrag({ snapStep: 0.5, adjust })
    canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 50 }))
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 63, clientY: 58, altKey: true }))
    expect(primary.position.x).toBeCloseTo(1.3, 5)
    expect(primary.position.z).toBeCloseTo(0.8, 5)
    expect(adjust).toHaveBeenCalledWith(primary, expect.any(Vector3), true)
    drag.dispose()
  })

  it('locks movement to the dominant axis while Shift is held and still snaps that axis', () => {
    const { drag, canvas, primary, follower } = setupDrag({ snapStep: 0.5 })
    primary.position.set(0.13, 0, 0.27)
    follower.position.set(2.13, 0, -0.73)
    canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 50 }))

    // Dominant X (+18 px = +1.8, +6 px = +0.6): Z stays locked at start (0.27), X snaps (0.13 + 1.8 = 1.93 → 2.0).
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 68, clientY: 56, shiftKey: true }))
    expect(primary.position.x).toBeCloseTo(2, 5)
    expect(primary.position.z).toBeCloseTo(0.27, 5)
    expect(follower.position.z).toBeCloseTo(-0.73, 5)

    // Dominant Z (+5 px = +0.5, +19 px = +1.9): X stays locked at start (0.13), Z snaps (0.27 + 1.9 = 2.17 → 2.0).
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 55, clientY: 69, shiftKey: true }))
    expect(primary.position.x).toBeCloseTo(0.13, 5)
    expect(primary.position.z).toBeCloseTo(2, 5)
    drag.dispose()
  })

  it('restores original positions on pointercancel and projects floor points when idle', () => {
    const { drag, canvas, primary, follower, commit } = setupDrag({ snapStep: 0.5 })
    const point = drag.floorPoint(70, 30)
    expect(point?.x).toBeCloseTo(2, 5)
    expect(point?.y).toBeCloseTo(0, 5)
    expect(point?.z).toBeCloseTo(-2, 5)

    canvas.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 50 }))
    expect(drag.floorPoint(70, 30)).toBeUndefined()
    canvas.dispatchEvent(pointerEvent('pointermove', { clientX: 70, clientY: 70 }))
    expect(primary.position.x).toBe(2)

    canvas.dispatchEvent(pointerEvent('pointercancel', { clientX: 70, clientY: 70 }))
    expect(primary.position.toArray()).toEqual([0, 0, 0])
    expect(follower.position.toArray()).toEqual([2, 0, -1])
    expect(commit).not.toHaveBeenCalled()
    drag.dispose()
  })
})
