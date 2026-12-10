import { AxesHelper, GridHelper, type Group, type Material } from 'three'
import { disposeObject } from './model-3d-loaders'

/** Rounds up to 1, 2 or 5 × 10^n, so the grid has whole-number cells. */
export function niceSize(value: number) {
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((candidate) => candidate * power >= value) ?? 10
  return step * power
}

/** Faint floor grid with axes, `size` model units across. */
export function gridObjects(size: number) {
  const grid = new GridHelper(size, 20, 0x64748b, 0x94a3b8)
  const gridMaterial = grid.material as Material
  gridMaterial.transparent = true
  gridMaterial.opacity = 0.45
  const axes = new AxesHelper(size / 10)
  axes.position.y = size / 2000
  return [grid, axes]
}

/** Replaces the grid and axes in `group` with ones `size` model units across. */
export function rebuildGrid(group: Group, size: number) {
  group.children.forEach((child) => disposeObject(child))
  group.clear()
  group.add(...gridObjects(size))
}
