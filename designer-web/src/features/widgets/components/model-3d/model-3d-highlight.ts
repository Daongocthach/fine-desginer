import { Box3, BoxHelper, Sphere, type Object3D, type Scene } from 'three'

const SELECTED_COLOR = 0xf59e0b
const HOVER_COLOR = 0x3b82f6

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

/** Bounding sphere of an object in world space, or `undefined` when it has no geometry. */
export function boundsOf(object: Object3D): Sphere | undefined {
  object.updateWorldMatrix(true, true)
  const box = new Box3().setFromObject(object)
  return box.isEmpty() ? undefined : box.getBoundingSphere(new Sphere())
}
