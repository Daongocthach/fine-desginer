import { Box3, Box3Helper, BoxHelper, Sphere, Vector3, type Object3D, type Scene } from 'three'

const SELECTED_COLOR = 0xf59e0b
const HOVER_COLOR = 0x3b82f6
const FOCUS_COLOR = 0x22d3ee

/**
 * Box outlines of the selected parts and objects (amber) and of the part
 * under the pointer in the 3D editor's part list (blue).
 */
export class SceneHighlights {
  private boxes: BoxHelper[] = []
  private selected: readonly string[] = []
  private hover: string | null = null

  constructor(
    private readonly scene: Scene,
    private readonly resolve: (key: string) => Object3D | undefined,
  ) {}

  set(selected: readonly string[], hover: string | null) {
    this.selected = selected
    this.hover = hover
    this.rebuild()
  }

  /** Outlines the keys again (after a load or a rebuilt object, other objects stand behind them). */
  rebuild() {
    this.clear()
    for (const key of this.selected) this.add(key, SELECTED_COLOR)
    if (this.hover && !this.selected.includes(this.hover)) this.add(this.hover, HOVER_COLOR)
  }

  clear() {
    for (const box of this.boxes) {
      this.scene.remove(box)
      box.dispose()
    }
    this.boxes = []
  }

  /** Follows moving parts. */
  update() {
    for (const box of this.boxes) box.update()
  }

  private add(key: string, color: number) {
    const object = this.resolve(key)
    if (!object) return
    const box = new BoxHelper(object, color)
    this.scene.add(box)
    this.boxes.push(box)
  }
}

/**
 * Box around the part a runtime FOCUS_3D flew to (cyan), so the operator
 * sees what is selected; replaced by the next focus, removed by home.
 */
export class FocusMark {
  private helper?: Box3Helper

  constructor(
    private readonly scene: Scene,
    /** Shows (or, with no box, hides) the part's name badge. */
    private readonly badge: (box: Box3 | undefined, name: string, part?: string) => void,
  ) {}

  show(box: Box3 | undefined, name = '', part?: string) {
    this.clear()
    this.badge(box, name, part)
    if (!box) return
    const padded = box.clone().expandByScalar(Math.max(box.getSize(new Vector3()).length() * 0.02, 0.01))
    this.helper = new Box3Helper(padded, FOCUS_COLOR)
    this.scene.add(this.helper)
  }

  clear() {
    this.badge(undefined, '')
    if (!this.helper) return
    this.scene.remove(this.helper)
    this.helper.dispose()
    this.helper = undefined
  }
}

/** Bounding sphere of an object in world space, or `undefined` when it has no geometry. */
export function boundsOf(object: Object3D): Sphere | undefined {
  object.updateWorldMatrix(true, true)
  const box = new Box3().setFromObject(object)
  return box.isEmpty() ? undefined : box.getBoundingSphere(new Sphere())
}
