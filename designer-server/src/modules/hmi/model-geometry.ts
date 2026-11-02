import { readFile } from 'node:fs/promises';
import { glbJson, glbObjectTree, type PartNode } from './model-parts';

/** Triangles of one part in model coordinates (the frame of `config.parts[].pivot`). */
export interface PartTriangles {
  /** x, y, z per vertex. */
  positions: Float64Array;
  /** Three vertex indices per triangle. */
  indices: Uint32Array;
}

interface GltfGeometryJson {
  nodes?: {
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }[];
  meshes?: {
    primitives?: {
      attributes?: { POSITION?: number };
      indices?: number;
      extensions?: Record<string, unknown>;
    }[];
  }[];
  accessors?: {
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
    normalized?: boolean;
    min?: number[];
    max?: number[];
  }[];
  bufferViews?: {
    buffer: number;
    byteOffset?: number;
    byteLength: number;
    byteStride?: number;
  }[];
  extensionsRequired?: string[];
}

/** One drawn primitive: its part key and world matrix (column-major, model frame). */
interface Drawable {
  key: string;
  matrix: Float64Array;
  mesh: number;
  primitive: number;
}

/** Axis-aligned box in model coordinates. */
export interface ModelBounds {
  min: [number, number, number];
  max: [number, number, number];
}

const GLB_BIN_CHUNK = 0x004e4942;
const FLOAT = 5126;
const INDEX_SIZES: Record<number, number> = { 5121: 1, 5123: 2, 5125: 4 };

/** Model geometry of a stored GLB, addressed by the viewer's part keys. */
export class GlbGeometry {
  private readonly drawables: Drawable[];

  private constructor(
    private readonly json: GltfGeometryJson,
    private readonly bin: Buffer,
  ) {
    const unsupported = (json.extensionsRequired ?? []).filter(
      (name) => name !== 'KHR_materials_unlit',
    );
    if (unsupported.length)
      throw new Error(`Unsupported GLB compression: ${unsupported.join(', ')}`);
    this.drawables = [];
    const walk = (object: PartNode, key: string, parent: Float64Array) => {
      const node =
        object.node === undefined ? undefined : json.nodes?.[object.node];
      const matrix = node ? multiply(parent, localMatrix(node)) : parent;
      if (object.draw) this.drawables.push({ key, matrix, ...object.draw });
      object.children.forEach((child, index) =>
        walk(child, `${key}/${index}`, matrix),
      );
    };
    glbObjectTree(json).forEach((root, index) =>
      walk(root, String(index), identity()),
    );
  }

  static async read(file: string): Promise<GlbGeometry> {
    return GlbGeometry.parse(await readFile(file));
  }

  static parse(content: Buffer): GlbGeometry {
    const json = glbJson(content) as GltfGeometryJson;
    const jsonLength = content.readUInt32LE(12);
    const binStart = 20 + jsonLength + ((4 - (jsonLength % 4)) % 4);
    let bin: Buffer = Buffer.alloc(0);
    if (
      content.length >= binStart + 8 &&
      content.readUInt32LE(binStart + 4) === GLB_BIN_CHUNK
    ) {
      bin = content.subarray(
        binStart + 8,
        binStart + 8 + content.readUInt32LE(binStart),
      );
    }
    return new GlbGeometry(json, bin);
  }

  /** Whether a part (or something below it) draws triangles. */
  hasPart(key: string): boolean {
    return this.drawables.some((drawable) => inside(drawable.key, key));
  }

  /**
   * Box around everything the model draws, in model coordinates: the corners
   * of each primitive's position range, through its world matrix (a little
   * loose for rotated parts, exact enough to size and place the model).
   */
  bounds(): ModelBounds | undefined {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const drawable of this.drawables) {
      const primitive =
        this.json.meshes?.[drawable.mesh]?.primitives?.[drawable.primitive];
      const index = primitive?.attributes?.POSITION;
      if (index === undefined) continue;
      const range = this.positionRange(index);
      if (!range) continue;
      const m = drawable.matrix;
      for (const x of [range.min[0], range.max[0]])
        for (const y of [range.min[1], range.max[1]])
          for (const z of [range.min[2], range.max[2]]) {
            const point = [
              m[0] * x + m[4] * y + m[8] * z + m[12],
              m[1] * x + m[5] * y + m[9] * z + m[13],
              m[2] * x + m[6] * y + m[10] * z + m[14],
            ];
            for (let axis = 0; axis < 3; axis++) {
              min[axis] = Math.min(min[axis], point[axis]);
              max[axis] = Math.max(max[axis], point[axis]);
            }
          }
    }
    if (!Number.isFinite(min[0])) return undefined;
    return {
      min: min as ModelBounds['min'],
      max: max as ModelBounds['max'],
    };
  }

  /** Triangles of a part and everything below it, in model coordinates. */
  triangles(key: string): PartTriangles {
    const positions: number[] = [];
    const indices: number[] = [];
    for (const drawable of this.drawables) {
      if (!inside(drawable.key, key)) continue;
      const primitive =
        this.json.meshes?.[drawable.mesh]?.primitives?.[drawable.primitive];
      if (primitive?.attributes?.POSITION === undefined) continue;
      const offset = positions.length / 3;
      const local = this.readVectors(primitive.attributes.POSITION);
      const m = drawable.matrix;
      for (let i = 0; i < local.length; i += 3) {
        const [x, y, z] = [local[i], local[i + 1], local[i + 2]];
        positions.push(
          m[0] * x + m[4] * y + m[8] * z + m[12],
          m[1] * x + m[5] * y + m[9] * z + m[13],
          m[2] * x + m[6] * y + m[10] * z + m[14],
        );
      }
      const count = local.length / 3;
      const index =
        primitive.indices === undefined
          ? undefined
          : this.readIndices(primitive.indices);
      if (index) for (const value of index) indices.push(value + offset);
      else
        for (let i = 0; i < count - (count % 3); i++) indices.push(i + offset);
    }
    return {
      positions: Float64Array.from(positions),
      indices: Uint32Array.from(indices),
    };
  }

  /** Position range of an accessor: its declared min/max, else read from the data. */
  private positionRange(accessorIndex: number) {
    const accessor = this.json.accessors?.[accessorIndex];
    if (accessor?.min?.length === 3 && accessor.max?.length === 3)
      return { min: accessor.min, max: accessor.max };
    const values = this.readVectors(accessorIndex);
    if (!values.length) return undefined;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < values.length; i++) {
      min[i % 3] = Math.min(min[i % 3], values[i]);
      max[i % 3] = Math.max(max[i % 3], values[i]);
    }
    return { min, max };
  }

  private view(accessorIndex: number) {
    const accessor = this.json.accessors?.[accessorIndex];
    const view =
      accessor?.bufferView === undefined
        ? undefined
        : this.json.bufferViews?.[accessor.bufferView];
    if (!accessor || !view || view.buffer !== 0)
      throw new Error('Unsupported GLB accessor');
    return {
      accessor,
      start: (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
      stride: view.byteStride,
    };
  }

  private readVectors(accessorIndex: number): Float32Array {
    const { accessor, start, stride } = this.view(accessorIndex);
    if (accessor.componentType !== FLOAT || accessor.type !== 'VEC3')
      throw new Error('Unsupported GLB positions');
    const step = stride ?? 12;
    const out = new Float32Array(accessor.count * 3);
    for (let i = 0; i < accessor.count; i++) {
      const at = start + i * step;
      out[i * 3] = this.bin.readFloatLE(at);
      out[i * 3 + 1] = this.bin.readFloatLE(at + 4);
      out[i * 3 + 2] = this.bin.readFloatLE(at + 8);
    }
    return out;
  }

  private readIndices(accessorIndex: number): Uint32Array {
    const { accessor, start, stride } = this.view(accessorIndex);
    const size = INDEX_SIZES[accessor.componentType];
    if (!size || accessor.type !== 'SCALAR')
      throw new Error('Unsupported GLB indices');
    const step = stride ?? size;
    const out = new Uint32Array(accessor.count - (accessor.count % 3));
    for (let i = 0; i < out.length; i++) {
      const at = start + i * step;
      out[i] =
        size === 1
          ? this.bin.readUInt8(at)
          : size === 2
            ? this.bin.readUInt16LE(at)
            : this.bin.readUInt32LE(at);
    }
    return out;
  }
}

function inside(key: string, part: string) {
  return key === part || key.startsWith(`${part}/`);
}

function identity(): Float64Array {
  return Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

/** Column-major `a × b`. */
function multiply(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(16);
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  return out;
}

/** Node matrix, or its translation × rotation × scale. */
function localMatrix(
  node: NonNullable<GltfGeometryJson['nodes']>[number],
): Float64Array {
  if (node.matrix?.length === 16) return Float64Array.from(node.matrix);
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  return Float64Array.from([
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ]);
}
