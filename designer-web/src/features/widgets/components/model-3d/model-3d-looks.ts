import { Color, Mesh, type Material, type Object3D } from 'three'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { Model3DPartStyle, Model3DPartValues } from '../../types'
import { DEFAULT_BLINK_COLOR, DEFAULT_BLINK_PERIOD_MS } from '../../utils/model-3d.utils'

/** How one part is drawn: its colour, opacity (%) and glow. */
export interface PartLook {
  color?: string
  opacity?: number
  blink?: { color: string; periodMs: number }
}

type LookMaterial = Material & { color?: Color; emissive?: Color; vertexColors?: boolean }

/** A cloned material that glows on and off; `channel` is its emissive colour, or its colour without one. */
export interface BlinkingMaterial {
  material: LookMaterial
  channel: Color
  base: Color
  glow: Color
  periodMs: number
}

/**
 * What of the bound part values changes how parts look (colour, visibility,
 * opacity, glow, and which parts are bound), not how they are posed: the
 * scene re-applies looks (cloning materials) only when it changes.
 */
export function boundLookKey(values: Record<string, Model3DPartValues>): string {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((key) => {
        const { color, visible, opacity, blink } = values[key]
        return [key, color ?? null, visible ?? null, opacity ?? null, blink ?? null]
      }),
  )
}

/** Look of a part from its style and bound values (bound values win); `undefined` when it is drawn as loaded. */
export function partLook(style: Model3DPartStyle | undefined, bound: Model3DPartValues): PartLook | undefined {
  const color = bound.color ?? style?.color
  const opacity = bound.opacity ?? style?.opacity
  const look: PartLook = {}
  if (color) look.color = color
  if (opacity !== undefined && opacity < 100) look.opacity = Math.max(opacity, 0)
  if (bound.blink)
    look.blink = {
      color: style?.blinkColor ?? DEFAULT_BLINK_COLOR,
      periodMs: style?.blinkPeriodMs ?? DEFAULT_BLINK_PERIOD_MS,
    }
  return Object.keys(look).length ? look : undefined
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

/**
 * Draws a part (and everything below it) with a look: every material is
 * cloned (shared materials stay untouched), recoloured, made see-through and
 * registered to glow. A material that already glows (a blinking parent)
 * keeps glowing in its clone.
 */
export function applyLook(object: Object3D, look: PartLook, created: Material[], blinking: BlinkingMaterial[]) {
  const color = look.color ? new Color(paintFallbackColor(look.color)) : undefined
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const replaced = materialsOf(child).map((material) => {
      const clone = material.clone() as LookMaterial
      if (color && clone.color) {
        clone.color.copy(color)
        if ('vertexColors' in clone) clone.vertexColors = false
      }
      if (look.opacity !== undefined) {
        clone.transparent = true
        clone.opacity = material.opacity * (look.opacity / 100)
        // See-through parts must not hide what is behind them.
        clone.depthWrite = false
      }
      const inherited = blinking.find((entry) => entry.material === material)
      const blink = look.blink
        ? { glow: new Color(paintFallbackColor(look.blink.color)), periodMs: look.blink.periodMs }
        : inherited && { glow: inherited.glow, periodMs: inherited.periodMs }
      const channel = clone.emissive ?? clone.color
      if (blink && channel) {
        const base = inherited ? inherited.base.clone() : channel.clone()
        if (look.color && !clone.emissive) base.copy(channel)
        blinking.push({ material: clone, channel, base, glow: blink.glow, periodMs: blink.periodMs })
      }
      created.push(clone)
      return clone
    })
    child.material = Array.isArray(child.material) ? replaced : replaced[0]
  })
}

/** Glow of the blinking materials at `time` (ms): a smooth pulse from their colour to the glow colour. */
export function updateBlinking(blinking: readonly BlinkingMaterial[], time: number) {
  for (const entry of blinking) {
    const phase = (time % entry.periodMs) / entry.periodMs
    const strength = (1 - Math.cos(2 * Math.PI * phase)) / 2
    entry.channel.copy(entry.base).lerp(entry.glow, strength)
  }
}
