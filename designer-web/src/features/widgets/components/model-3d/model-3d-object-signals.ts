import { Color, MathUtils, Mesh, type Material, type Object3D } from 'three'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { Model3DSignal } from '../../types'

/** Speed of a spin signal bound to an on/off tag (revolutions per minute). */
export const DEFAULT_SPIN_RPM = 60
/** A level part never shrinks to nothing (a flat liquid surface stays visible). */
const MIN_LEVEL = 0.001

type GlowMaterial = Material & { color?: Color; emissive?: Color; emissiveIntensity?: number }

interface Rest {
  node: Object3D
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const

function number(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function on(value: unknown): boolean {
  if (typeof value === 'string') return !['', '0', 'false', 'off'].includes(value.trim().toLowerCase())
  return Boolean(value)
}

const clamp = (value: number, limits?: [number, number]) =>
  limits ? Math.min(Math.max(value, Math.min(...limits)), Math.max(...limits)) : value

/**
 * Tag-driven parts of one generated model object: spin (rpm, or on/off at
 * 60 rpm), angle (degrees) and move (metres) about/along an axis through the
 * part's origin, level (0–100 % of its height, from its bottom) and lamps
 * that glow when on. Generated parts are never turned at rest, so their own
 * axes are the model's.
 */
export class ObjectSignals {
  private readonly rests = new Map<string, Rest>()
  /** Angle each spinning part has turned (radians). */
  private readonly spins = new Map<string, number>()

  constructor(
    private readonly model: Object3D,
    private readonly signals: readonly Model3DSignal[],
  ) {
    for (const signal of signals) {
      const node = model.getObjectByName(signal.part)
      if (!node) continue
      this.rests.set(signal.key, {
        node,
        position: node.position.toArray() as Rest['position'],
        rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
        scale: node.scale.toArray() as Rest['scale'],
      })
    }
  }

  /** Poses the parts for `values` and lights the lamps that are on (materials cloned into `created`). */
  apply(values: Record<string, unknown> | undefined, created: Material[]) {
    for (const signal of this.signals) {
      const rest = this.rests.get(signal.key)
      if (!rest) continue
      const { node } = rest
      const value = values?.[signal.key]
      const axis = AXIS_INDEX[signal.axis ?? 'y']
      node.position.fromArray(rest.position)
      node.rotation.set(...rest.rotation)
      node.scale.fromArray(rest.scale)
      node.visible = true
      if (signal.kind === 'spin') {
        node.rotation[signal.axis ?? 'y'] = rest.rotation[axis] + (this.spins.get(signal.key) ?? 0)
      } else if (signal.kind === 'angle') {
        const degrees = clamp(number(value) ?? 0, signal.limits)
        node.rotation[signal.axis ?? 'y'] = rest.rotation[axis] + MathUtils.degToRad(degrees)
      } else if (signal.kind === 'move') {
        node.position.setComponent(axis, rest.position[axis] + clamp(number(value) ?? 0, signal.limits))
      } else if (signal.kind === 'level') {
        const level = Math.min(Math.max(number(value) ?? 0, 0), 100) / 100
        node.scale.y = rest.scale[1] * Math.max(level, MIN_LEVEL)
        node.visible = level > 0
      } else if (signal.kind === 'light' && on(value)) {
        glow(node, signal.color ?? '#facc15', created)
      }
    }
  }

  /** Turns the spinning parts on by `delta` seconds; returns whether any spins. */
  advance(values: Record<string, unknown> | undefined, delta: number): boolean {
    let spinning = false
    for (const signal of this.signals) {
      const rest = this.rests.get(signal.key)
      if (signal.kind !== 'spin' || !rest) continue
      const rpm = spinRpm(values?.[signal.key])
      if (!rpm) continue
      spinning = true
      const angle = ((this.spins.get(signal.key) ?? 0) + (rpm / 60) * 2 * Math.PI * delta) % (2 * Math.PI)
      this.spins.set(signal.key, angle)
      rest.node.rotation[signal.axis ?? 'y'] = rest.rotation[AXIS_INDEX[signal.axis ?? 'y']] + angle
    }
    return spinning
  }
}

/** Spin speed of a bound value: a number is rpm, on/off spins at the default speed. */
export function spinRpm(value: unknown): number {
  if (typeof value === 'boolean' || (typeof value === 'string' && !Number.isFinite(Number(value))))
    return on(value) ? DEFAULT_SPIN_RPM : 0
  return number(value) ?? 0
}

/** Lamp on: every material below the node lit in `color`. */
function glow(node: Object3D, color: string, created: Material[]) {
  const light = new Color(paintFallbackColor(color))
  node.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const replace = (material: Material) => {
      const clone = material.clone() as GlowMaterial
      clone.color?.copy(light)
      if (clone.emissive) {
        clone.emissive.copy(light)
        clone.emissiveIntensity = 1.2
      }
      created.push(clone)
      return clone
    }
    child.material = Array.isArray(child.material) ? child.material.map(replace) : replace(child.material)
  })
}
