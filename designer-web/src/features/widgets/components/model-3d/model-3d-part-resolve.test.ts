import { PerspectiveCamera, Sphere, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import {
  CameraTween,
  focusCameraGoal,
  homeCameraGoal,
  SceneCamera,
  smoothstep,
} from './model-3d-camera-tween'
import { resolveModel3DPartRef, type Model3DPartLookup } from './model-3d-part-resolve'

const lookup: Model3DPartLookup = {
  hasObject: (id) => id === 'obj-1',
  hasPartKey: (key) => ['0', '442/0/1', '442/0/2', '442/0/3', '442/0/4'].includes(key),
  parts: [
    { key: '0', name: 'Root' },
    { key: '442/0/1', name: 'CNC46' },
    { key: '442/0/2', name: 'Bolt' },
    { key: '442/0/3', name: 'Bolt' },
    { key: '442/0/4', name: '  Spindle  ' },
  ],
  partNames: {
    '442/0/4': 'Trục chính',
  },
}

describe('resolveModel3DPartRef', () => {
  it('resolves exact part key paths directly', () => {
    expect(resolveModel3DPartRef('442/0/1', lookup)).toEqual({ status: 'ok', key: '442/0/1' })
  })

  it('resolves scene object keys (obj:<id> and object:<id>) when the object exists', () => {
    expect(resolveModel3DPartRef('obj:obj-1', lookup)).toEqual({ status: 'ok', key: 'obj:obj-1' })
    expect(resolveModel3DPartRef('object:obj-1', lookup)).toEqual({ status: 'ok', key: 'obj:obj-1' })
    expect(resolveModel3DPartRef('object:missing', lookup)).toEqual({ status: 'not_found' })
    expect(resolveModel3DPartRef('obj:missing', lookup)).toEqual({ status: 'not_found' })
  })

  it('resolves a unique node name (including trimmed and custom display name)', () => {
    expect(resolveModel3DPartRef('CNC46', lookup)).toEqual({ status: 'ok', key: '442/0/1' })
    expect(resolveModel3DPartRef('Spindle', lookup)).toEqual({ status: 'ok', key: '442/0/4' })
    expect(resolveModel3DPartRef('Trục chính', lookup)).toEqual({ status: 'ok', key: '442/0/4' })
  })

  it('reports ambiguous when multiple nodes share the same name', () => {
    expect(resolveModel3DPartRef('Bolt', lookup)).toEqual({
      status: 'ambiguous',
      matches: ['442/0/2', '442/0/3'],
    })
  })

  it('reports not_found for missing or blank refs', () => {
    expect(resolveModel3DPartRef('CNC99', lookup)).toEqual({ status: 'not_found' })
    expect(resolveModel3DPartRef('   ', lookup)).toEqual({ status: 'not_found' })
  })
})

describe('CameraTween and camera goals', () => {
  it('interpolates position and target with smoothstep and stops at duration', () => {
    expect(smoothstep(0)).toBe(0)
    expect(smoothstep(0.5)).toBe(0.5)
    expect(smoothstep(0.25)).toBeCloseTo(0.15625)
    expect(smoothstep(1)).toBe(1)

    const camera = new PerspectiveCamera(45, 1, 0.1, 1000)
    const target = new Vector3(0, 0, 0)
    const tween = new CameraTween()
    tween.start(new Vector3(0, 0, 10), new Vector3(0, 0, 0), new Vector3(10, 0, 0), new Vector3(4, 2, 0), 1000, 100)
    expect(tween.active).toBe(true)

    expect(tween.step(camera, target, 600)).toBe(true)
    expect(camera.position.x).toBeCloseTo(5)
    expect(camera.position.z).toBeCloseTo(5)
    expect(target.x).toBeCloseTo(2)
    expect(target.y).toBeCloseTo(1)

    expect(tween.step(camera, target, 1100)).toBe(false)
    expect(tween.active).toBe(false)
    expect(camera.position.toArray()).toEqual([10, 0, 0])
    expect(target.toArray()).toEqual([4, 2, 0])
  })

  it('scales focus distance by the distance multiplier and uses saved home camera when present', () => {
    const camera = new PerspectiveCamera(45, 1, 0.1, 1000)
    camera.position.set(0, 0, 10)
    const target = new Vector3(0, 0, 0)
    const sphere = new Sphere(new Vector3(2, 0, 0), 1)
    const normal = focusCameraGoal(camera, target, sphere, 5, 1)
    const twice = focusCameraGoal(camera, target, sphere, 5, 2)
    expect(twice.position.distanceTo(twice.target)).toBeCloseTo(normal.position.distanceTo(normal.target) * 2)

    const saved = homeCameraGoal(camera, target, { position: [1, 2, 3], target: [4, 5, 6] }, new Vector3(0, 1, 0), 5)
    expect(saved.position.toArray()).toEqual([1, 2, 3])
    expect(saved.target.toArray()).toEqual([4, 5, 6])

    const fallback = homeCameraGoal(camera, target, undefined, new Vector3(0, 1, 0), 5)
    expect(fallback.target.toArray()).toEqual([0, 1, 0])
    expect(fallback.position.distanceTo(fallback.target)).toBeGreaterThan(5)
  })

  it('warns and leaves the camera untouched when a FOCUS_3D name is missing or ambiguous', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const camera = new PerspectiveCamera(45, 1, 0.1, 1000)
    camera.position.set(5, 5, 5)
    const target = new Vector3(0, 0, 0)
    const render = vi.fn()
    const view = new SceneCamera(camera, target, () => undefined, render)

    view.focus('Bolt', lookup, () => new Sphere(new Vector3(1, 0, 0), 1), { animate: true })
    view.focus('Unknown', lookup, () => new Sphere(new Vector3(1, 0, 0), 1), { animate: true })
    expect(warn).toHaveBeenCalledTimes(2)
    expect(render).not.toHaveBeenCalled()
    expect(camera.position.toArray()).toEqual([5, 5, 5])
    warn.mockRestore()
  })
})
