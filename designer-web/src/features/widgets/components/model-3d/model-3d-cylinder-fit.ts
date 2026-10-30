import { Vector3, type BufferGeometry, type Matrix4 } from 'three'
import type { Model3DCylinder } from '../../types'
import { roundPoint } from '../../utils/model-3d.utils'

/** Neighbouring triangles whose normals differ by less than this belong to the same smooth face. */
const SMOOTH_COS = Math.cos((20 * Math.PI) / 180)
/** Most triangles one face may grow to (a click must stay fast). */
const MAX_REGION = 50_000
/** Below this share of normal spread the face is flat, not round. */
const MIN_SPREAD = 0.01
/** Smallest arc (radians) the face must cover to give a reliable axis. */
const MIN_ARC = (12 * Math.PI) / 180
const REFINE_STEPS = 3

/** Triangles sharing an edge, per geometry (welded by position: CAD faces often split vertices). */
const adjacencyCache = new WeakMap<BufferGeometry, Int32Array[]>()

function vertexIndex(geometry: BufferGeometry, triangle: number, corner: number): number {
  const index = geometry.index
  return index ? index.getX(triangle * 3 + corner) : triangle * 3 + corner
}

function triangleCount(geometry: BufferGeometry): number {
  return Math.floor((geometry.index?.count ?? geometry.attributes.position.count) / 3)
}

function adjacencyOf(geometry: BufferGeometry): Int32Array[] {
  const cached = adjacencyCache.get(geometry)
  if (cached) return cached
  const position = geometry.attributes.position
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const quantum = Math.max(box.max.distanceTo(box.min) * 1e-6, 1e-9)
  const welded = new Map<string, number>()
  const weldedIds = new Int32Array(position.count)
  for (let vertex = 0; vertex < position.count; vertex++) {
    const key = `${Math.round(position.getX(vertex) / quantum)},${Math.round(position.getY(vertex) / quantum)},${Math.round(position.getZ(vertex) / quantum)}`
    let id = welded.get(key)
    if (id === undefined) welded.set(key, (id = welded.size))
    weldedIds[vertex] = id
  }
  const count = triangleCount(geometry)
  const edges = new Map<string, number[]>()
  for (let triangle = 0; triangle < count; triangle++) {
    for (let corner = 0; corner < 3; corner++) {
      const a = weldedIds[vertexIndex(geometry, triangle, corner)]
      const b = weldedIds[vertexIndex(geometry, triangle, (corner + 1) % 3)]
      if (a === b) continue
      const key = a < b ? `${a},${b}` : `${b},${a}`
      const list = edges.get(key)
      if (list) list.push(triangle)
      else edges.set(key, [triangle])
    }
  }
  const neighbours: number[][] = Array.from({ length: count }, () => [])
  for (const list of edges.values())
    for (const triangle of list) for (const other of list) if (other !== triangle) neighbours[triangle].push(other)
  const adjacency = neighbours.map((list) => Int32Array.from(list))
  adjacencyCache.set(geometry, adjacency)
  return adjacency
}

/** Centroid, unit normal and area of each visited triangle, in model coordinates. */
export interface Facet {
  centroid: Vector3
  normal: Vector3
  area: number
}

function facetOf(geometry: BufferGeometry, triangle: number, toModel: Matrix4): Facet {
  const position = geometry.attributes.position
  const [a, b, c] = [0, 1, 2].map((corner) =>
    new Vector3().fromBufferAttribute(position, vertexIndex(geometry, triangle, corner)).applyMatrix4(toModel),
  )
  const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a))
  const area = normal.length() / 2
  if (area > 0) normal.normalize()
  return { centroid: a.add(b).add(c).divideScalar(3), normal, area }
}

/** Smooth face around `seed`: neighbours are added while the normal turns gently from triangle to triangle. */
function growFace(geometry: BufferGeometry, seed: number, toModel: Matrix4): Facet[] {
  const adjacency = adjacencyOf(geometry)
  const facets = new Map<number, Facet>([[seed, facetOf(geometry, seed, toModel)]])
  const queue = [seed]
  while (queue.length && facets.size < MAX_REGION) {
    const triangle = queue.shift()!
    const normal = facets.get(triangle)!.normal
    for (const next of adjacency[triangle] ?? []) {
      if (facets.has(next)) continue
      const facet = facetOf(geometry, next, toModel)
      if (facet.area <= 0 || facet.normal.dot(normal) < SMOOTH_COS) continue
      facets.set(next, facet)
      queue.push(next)
    }
  }
  return [...facets.values()]
}

/** Eigenvector of the smallest eigenvalue of a symmetric 3×3 matrix (Jacobi), with the eigenvalues ascending. */
export function smallestEigenvector(matrix: number[][]): { vector: Vector3; values: [number, number, number] } {
  const a = matrix.map((row) => [...row])
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (let sweep = 0; sweep < 32; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2
    if (off < 1e-20) break
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(a[p][q]) < 1e-30) continue
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p]
        const akq = a[k][q]
        a[k][p] = c * akp - s * akq
        a[k][q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k]
        const aqk = a[q][k]
        a[p][k] = c * apk - s * aqk
        a[q][k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p]
        const vkq = v[k][q]
        v[k][p] = c * vkp - s * vkq
        v[k][q] = s * vkp + c * vkq
      }
    }
  }
  const order = [0, 1, 2].sort((x, y) => a[x][x] - a[y][y])
  const smallest = order[0]
  return {
    vector: new Vector3(v[0][smallest], v[1][smallest], v[2][smallest]).normalize(),
    values: order.map((i) => a[i][i]) as [number, number, number],
  }
}

/** Solves a 3×3 linear system (Cramer); `undefined` when singular. */
function solve3(m: number[][], b: number[]): [number, number, number] | undefined {
  const det = (x: number[][]) =>
    x[0][0] * (x[1][1] * x[2][2] - x[1][2] * x[2][1]) -
    x[0][1] * (x[1][0] * x[2][2] - x[1][2] * x[2][0]) +
    x[0][2] * (x[1][0] * x[2][1] - x[1][1] * x[2][0])
  const d = det(m)
  if (Math.abs(d) < 1e-30) return undefined
  return [0, 1, 2].map(
    (column) => det(m.map((row, i) => row.map((value, j) => (j === column ? b[i] : value)))) / d,
  ) as [number, number, number]
}

interface Fit {
  axis: Vector3
  center: Vector3
  radius: number
  spread: number
}

/** Axis from the normals (they are all perpendicular to it), then the circle the centroids lie on. */
function fitFacets(facets: Facet[]): Fit | undefined {
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  let total = 0
  for (const { normal, area } of facets) {
    const n = normal.toArray()
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += area * n[i] * n[j]
    total += area
  }
  if (total <= 0) return undefined
  const { vector: axis, values } = smallestEigenvector(m)
  const spread = values[1] / total
  // Weighted algebraic circle fit in the plane across the axis: x² + y² + Dx + Ey + F = 0.
  const u = new Vector3(1, 0, 0)
  if (Math.abs(axis.x) > 0.9) u.set(0, 1, 0)
  u.sub(axis.clone().multiplyScalar(u.dot(axis))).normalize()
  const v = new Vector3().crossVectors(axis, u)
  const normal = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  const rhs = [0, 0, 0]
  for (const { centroid, area } of facets) {
    const x = centroid.dot(u)
    const y = centroid.dot(v)
    const row = [x, y, 1]
    const z = -(x * x + y * y)
    for (let i = 0; i < 3; i++) {
      rhs[i] += area * row[i] * z
      for (let j = 0; j < 3; j++) normal[i][j] += area * row[i] * row[j]
    }
  }
  const solution = solve3(normal, rhs)
  if (!solution) return undefined
  const [d, e, f] = solution
  const cx = -d / 2
  const cy = -e / 2
  const radiusSq = cx * cx + cy * cy - f
  if (!(radiusSq > 0)) return undefined
  return { axis, center: u.multiplyScalar(cx).addScaledVector(v, cy), radius: Math.sqrt(radiusSq), spread }
}

/** Offset of a point from the axis, across it. */
function offsetOf(point: Vector3, fit: Fit): Vector3 {
  const offset = point.clone().sub(fit.center)
  return offset.addScaledVector(fit.axis, -offset.dot(fit.axis))
}

/** Radial direction of a point from the axis (unit), or `undefined` on the axis. */
function radialOf(point: Vector3, fit: Fit): Vector3 | undefined {
  const offset = offsetOf(point, fit)
  const length = offset.length()
  return length > 1e-12 ? offset.divideScalar(length) : undefined
}

/** Facets that lie on the fitted cylinder: at its radius, with normals pointing away from (or to) the axis. */
function inliers(facets: Facet[], fit: Fit): Facet[] {
  const tolerance = fit.radius * 0.08
  return facets.filter(({ centroid, normal }) => {
    const radial = radialOf(centroid, fit)
    if (!radial) return false
    return (
      Math.abs(offsetOf(centroid, fit).length() - fit.radius) <= tolerance &&
      Math.abs(normal.dot(fit.axis)) < 0.3 &&
      Math.abs(normal.dot(radial)) > 0.85
    )
  })
}

/** Angle (radians) the facets cover around the axis. */
function arcOf(facets: Facet[], fit: Fit): number {
  const u = radialOf(facets[0].centroid, fit)
  if (!u) return 0
  const v = new Vector3().crossVectors(fit.axis, u)
  const angles = facets
    .map(({ centroid }) => radialOf(centroid, fit))
    .filter((radial): radial is Vector3 => Boolean(radial))
    .map((radial) => Math.atan2(radial.dot(v), radial.dot(u)))
    .sort((a, b) => a - b)
  if (angles.length < 2) return 0
  // The arc is the full turn minus the largest gap between neighbouring angles.
  let gap = angles[0] + 2 * Math.PI - angles[angles.length - 1]
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1])
  return 2 * Math.PI - gap
}

/**
 * Joint axis of a round face (shaft, bore, flange rim, motor housing) from the
 * smooth facets around it: the axis is the direction all normals are
 * perpendicular to, the centre the circle the facets lie on. Returns `null`
 * when the facets are flat or do not lie on one cylinder. `hit` (model
 * coordinates) is projected on the axis as the joint origin.
 */
export function fitCylinderToFacets(facets: Facet[], hit: Vector3): Model3DCylinder | null {
  let current = facets
  let fit = fitFacets(current)
  for (let step = 0; fit && step < REFINE_STEPS; step++) {
    const kept = inliers(current, fit)
    if (kept.length < 4) return null
    if (kept.length === current.length) break
    current = kept
    fit = fitFacets(current)
  }
  if (!fit || fit.spread < MIN_SPREAD || arcOf(current, fit) < MIN_ARC) return null
  const axis = fit.axis.clone()
  // Stable sign: the largest component points the positive way.
  const components = axis.toArray()
  const largest = components.reduce(
    (best, value, index) => (Math.abs(value) > Math.abs(components[best]) ? index : best),
    0,
  )
  if (components[largest] < 0) axis.negate()
  const pivot = fit.center.clone().addScaledVector(axis, hit.clone().sub(fit.center).dot(axis))
  return {
    pivot: roundPoint(pivot.toArray()),
    axis: roundPoint(axis.toArray()),
    radius: Number(fit.radius.toPrecision(6)),
  }
}

/**
 * Joint axis of the round face under a click: grows the smooth face around
 * triangle `faceIndex` of `geometry` (moved to model coordinates by
 * `toModel`), then fits a cylinder to it.
 */
export function fitCylinderAt(
  geometry: BufferGeometry,
  faceIndex: number,
  toModel: Matrix4,
  hit: Vector3,
): Model3DCylinder | null {
  if (!geometry.attributes.position || faceIndex < 0 || faceIndex >= triangleCount(geometry)) return null
  return fitCylinderToFacets(growFace(geometry, faceIndex, toModel), hit)
}
