import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Material } from 'three'
import { describe, expect, it } from 'vitest'
import { applyLook, boundLookKey, partLook, updateBlinking, type BlinkingMaterial } from './model-3d-looks'

describe('partLook', () => {
  it('lets bound values win and leaves plain parts alone', () => {
    expect(partLook(undefined, {})).toBeUndefined()
    expect(partLook({ color: '#111111', opacity: 40 }, { color: '#222222' })).toEqual({ color: '#222222', opacity: 40 })
    expect(partLook({ opacity: 40 }, { opacity: 100 })).toBeUndefined()
    expect(partLook({ blinkColor: '#00ff00', blinkPeriodMs: 500 }, { blink: true })).toEqual({
      blink: { color: '#00ff00', periodMs: 500 },
    })
    expect(partLook({}, { blink: false })).toBeUndefined()
  })
})

describe('applyLook', () => {
  it('clones the materials, so shared ones stay untouched', () => {
    const shared = new MeshStandardMaterial({ color: '#ffffff' })
    const a = new Mesh(new BoxGeometry(), shared)
    const b = new Mesh(new BoxGeometry(), shared)
    const created: Material[] = []
    applyLook(a, { color: '#ff0000', opacity: 50 }, created, [])
    const clone = a.material as MeshStandardMaterial
    expect(clone).not.toBe(shared)
    expect(clone.color.getHexString()).toBe('ff0000')
    expect(clone.transparent).toBe(true)
    expect(clone.opacity).toBe(0.5)
    expect(clone.depthWrite).toBe(false)
    expect(b.material).toBe(shared)
    expect(created).toEqual([clone])
  })

  it('pulses the glow and keeps a blinking parent glowing under a recoloured child', () => {
    const root = new Group()
    const child = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ emissive: '#000000' }))
    root.add(child)
    const blinking: BlinkingMaterial[] = []
    applyLook(root, { blink: { color: '#ff0000', periodMs: 1000 } }, [], blinking)
    applyLook(child, { color: '#0000ff' }, [], blinking)
    expect(blinking).toHaveLength(2)
    const material = child.material as MeshStandardMaterial
    expect(blinking[1].material).toBe(material)
    updateBlinking(blinking, 500)
    expect(material.emissive.getHexString()).toBe('ff0000')
    updateBlinking(blinking, 1000)
    expect(material.emissive.getHexString()).toBe('000000')
  })

  it('blinks the colour of materials without an emissive channel', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: '#000000' }))
    const blinking: BlinkingMaterial[] = []
    applyLook(mesh, { blink: { color: '#ffffff', periodMs: 200 } }, [], blinking)
    updateBlinking(blinking, 100)
    expect((mesh.material as MeshBasicMaterial).color.equals(new Color('#ffffff'))).toBe(true)
  })
})

describe('boundLookKey', () => {
  it('ignores motion values and changes with looks', () => {
    const base = boundLookKey({ arm: { angle: 10, color: '#f00' }, fan: { spin: 90 } })
    expect(boundLookKey({ fan: { spin: 180 }, arm: { angle: 45, color: '#f00' } })).toBe(base)
    expect(boundLookKey({ arm: { angle: 10, color: '#0f0' }, fan: { spin: 90 } })).not.toBe(base)
    expect(boundLookKey({ arm: { angle: 10, color: '#f00' }, fan: { spin: 90, blink: true } })).not.toBe(base)
    expect(boundLookKey({ arm: { angle: 10, color: '#f00' } })).not.toBe(base)
  })
})
