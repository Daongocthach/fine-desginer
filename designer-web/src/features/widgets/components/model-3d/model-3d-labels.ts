import { Box3, Vector3, type Camera, type Object3D, type Scene } from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
import type { Model3DLabel, Model3DLabelValues } from '../../types'
import { DEFAULT_LABEL_FONT_SIZE, labelText } from '../../utils/model-3d-labels.utils'

const DEFAULT_TEXT_COLOR = '#ffffff'
const DEFAULT_BACKGROUND = 'rgba(15, 23, 42, 0.82)'

interface ShownLabel {
  label: Model3DLabel
  object: CSS2DObject
  textEl: HTMLSpanElement
  partName: string
}

/**
 * HTML labels pinned above model parts (drawn by three's CSS2DRenderer on top
 * of the canvas). Each label hangs under its part, so it follows the part's
 * motion and hides with it; the text shows the caption and bound value.
 */
export class ModelLabels {
  private readonly renderer = new CSS2DRenderer()
  private readonly shown = new Map<string, ShownLabel>()
  private values: Record<string, Model3DLabelValues> = {}
  /** Name badge above the part a runtime FOCUS_3D marked. */
  private badge?: CSS2DObject
  /** Label of the marked part, outlined instead of a badge. */
  private focused?: HTMLElement

  constructor(container: HTMLElement) {
    const element = this.renderer.domElement
    element.style.position = 'absolute'
    element.style.inset = '0'
    element.style.pointerEvents = 'none'
    element.style.overflow = 'hidden'
    container.appendChild(element)
  }

  /**
   * Places the labels: above the top centre of each part's bounds (read in
   * the current world pose, so call it with the parts at rest), moved by the
   * label offset (view axes, Y up, model units).
   */
  build(labels: readonly Model3DLabel[], part: (key: string) => Object3D | undefined) {
    this.clear()
    for (const label of labels) {
      const object = part(label.part)
      if (!object) continue
      const box = new Box3().setFromObject(object)
      if (box.isEmpty()) continue
      const anchor = new Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2)
      if (label.offset) anchor.add(new Vector3(...label.offset))
      const element = document.createElement('div')
      Object.assign(element.style, {
        padding: '2px 6px',
        borderRadius: '4px',
        whiteSpace: 'nowrap',
        fontWeight: '500',
        lineHeight: '1.3',
        fontVariantNumeric: 'tabular-nums',
        background: label.background === 'transparent' ? 'transparent' : (label.background ?? DEFAULT_BACKGROUND),
        fontSize: `${label.fontSize ?? DEFAULT_LABEL_FONT_SIZE}px`,
      })
      const textEl = document.createElement('span')
      element.appendChild(textEl)
      const pinned = new CSS2DObject(element)
      // Bottom centre of the label on the anchor.
      pinned.center.set(0.5, 1)
      pinned.position.copy(object.worldToLocal(anchor))
      object.add(pinned)
      this.shown.set(label.id, { label, object: pinned, textEl, partName: object.name })
    }
    this.paint()
  }

  setValues(values: Record<string, Model3DLabelValues>) {
    this.values = values
    this.paint()
  }

  render(scene: Scene, camera: Camera) {
    if (this.shown.size || this.badge) this.renderer.render(scene, camera)
  }

  /** Shows `text` in a badge above the top centre of `box` (world space); no box hides it. */
  showBadge(scene: Scene, box: Box3 | undefined, text: string, part?: string) {
    this.hideBadge()
    if (!box) return
    const label = part ? [...this.shown.values()].find((shown) => shown.label.part === part) : undefined
    if (label) {
      // The part already has a label: outline it rather than stacking a badge on it.
      this.focused = label.object.element
      Object.assign(this.focused.style, { outline: '2px solid #22d3ee', boxShadow: '0 0 12px rgba(34, 211, 238, 0.6)' })
      return
    }
    if (!text) return
    const element = document.createElement('div')
    element.textContent = text
    Object.assign(element.style, {
      padding: '3px 10px',
      marginBottom: '6px',
      borderRadius: '999px',
      whiteSpace: 'nowrap',
      fontSize: '13px',
      fontWeight: '700',
      letterSpacing: '0.02em',
      color: '#ecfeff',
      background: 'rgba(8, 47, 73, 0.9)',
      border: '1px solid #22d3ee',
      boxShadow: '0 0 12px rgba(34, 211, 238, 0.45)',
    })
    this.badge = new CSS2DObject(element)
    this.badge.center.set(0.5, 1)
    this.badge.position.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2)
    scene.add(this.badge)
  }

  hideBadge() {
    if (this.focused) Object.assign(this.focused.style, { outline: '', boxShadow: '' })
    this.focused = undefined
    if (!this.badge) return
    this.badge.removeFromParent()
    this.badge.element.remove()
    this.badge = undefined
  }

  setSize(width: number, height: number) {
    this.renderer.setSize(width, height)
  }

  clear() {
    for (const { object } of this.shown.values()) {
      object.removeFromParent()
      object.element.remove()
    }
    this.shown.clear()
    this.focused = undefined
  }

  dispose() {
    this.clear()
    this.hideBadge()
    this.renderer.domElement.remove()
  }

  private paint() {
    for (const { label, textEl, partName } of this.shown.values()) {
      const bound = this.values[label.id] ?? {}
      const box = textEl.parentElement
      if (box) box.style.borderLeft = bound.accent ? `3px solid ${bound.accent}` : ''
      textEl.textContent = labelText(label, bound.value, partName)
      const textColor = bound.color ?? label.color ?? DEFAULT_TEXT_COLOR
      if (isGradientPaint(textColor)) {
        Object.assign(textEl.style, paintToCss(textColor, 'text'))
      } else {
        textEl.style.backgroundImage = ''
        textEl.style.webkitBackgroundClip = ''
        textEl.style.backgroundClip = ''
        textEl.style.webkitTextFillColor = ''
        textEl.style.color = textColor
      }
    }
  }
}
