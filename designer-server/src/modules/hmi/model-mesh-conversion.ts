import { GlbBuilder, type GltfNode } from './model-conversion';

/** Mesh formats re-encoded to GLB on upload. */
export type ConvertibleMeshFormat = 'stl' | 'obj';

/**
 * Converts an STL or OBJ upload to GLB: shared (welded) vertices, binary
 * floats and uint16 indices where they fit, so the file is several times
 * smaller than the source (ASCII files over ten times) and loads faster.
 * Files without normals are stored without them: the viewer (GLTFLoader)
 * shades them flat, as it showed the STL/OBJ before.
 */
export function convertMeshToGlb(
  format: ConvertibleMeshFormat,
  content: Uint8Array,
  name: string,
): Uint8Array {
  return format === 'stl' ? stlToGlb(content, name) : objToGlb(content, name);
}

/* ------------------------------------------------------------------ STL */

/**
 * One node, one mesh. STL from CAD is Z-up; the vertices are turned Y-up here,
 * so the stored GLB stands upright with the GLB default up axis.
 */
export function stlToGlb(content: Uint8Array, name: string): Uint8Array {
  const welder = new VertexWelder();
  const triangles: number[] = [];
  const add = (x: number, y: number, z: number) =>
    triangles.push(welder.index(x, z, -y));
  const view = new DataView(
    content.buffer,
    content.byteOffset,
    content.byteLength,
  );
  if (
    content.length >= 84 &&
    84 + view.getUint32(80, true) * 50 === content.length
  ) {
    const count = view.getUint32(80, true);
    for (let triangle = 0; triangle < count; triangle++) {
      const offset = 84 + triangle * 50 + 12; // after the face normal
      for (let corner = 0; corner < 3; corner++) {
        const at = offset + corner * 12;
        add(
          view.getFloat32(at, true),
          view.getFloat32(at + 4, true),
          view.getFloat32(at + 8, true),
        );
      }
    }
  } else {
    const text = Buffer.from(
      content.buffer,
      content.byteOffset,
      content.byteLength,
    ).toString('latin1');
    const vertex = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    for (let match = vertex.exec(text); match; match = vertex.exec(text))
      add(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (triangles.length < 3) throw new Error('The STL file has no triangles');
  const glb = new GlbBuilder();
  const mesh = glb.mesh(name, [
    primitive(glb, welder.positions(), undefined, triangles),
  ]);
  return glb.write(undefined, glb.node({ name, mesh }));
}

/* ------------------------------------------------------------------ OBJ */

interface ObjGroup {
  name: string;
  /** Corners as [position index, normal index or -1]. */
  corners: number[];
  hasAllNormals: boolean;
}

/**
 * One root node per `o`/`g` object that has faces, in file order, like the
 * OBJ viewer showed it (OBJLoader), so the part tree stays familiar. Polygons
 * are split into triangle fans; lines, points and materials are dropped
 * (no MTL file comes with the upload).
 */
export function objToGlb(content: Uint8Array, name: string): Uint8Array {
  const positions: number[] = [];
  const normals: number[] = [];
  const groups: ObjGroup[] = [{ name: '', corners: [], hasAllNormals: true }];
  let declared = false;
  const text = Buffer.from(
    content.buffer,
    content.byteOffset,
    content.byteLength,
  ).toString('utf8');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('v ') || line.startsWith('v\t')) {
      const [x, y, z] = line.slice(2).trim().split(/\s+/).map(Number);
      positions.push(x || 0, y || 0, z || 0);
    } else if (line.startsWith('vn')) {
      const [x, y, z] = line.slice(2).trim().split(/\s+/).map(Number);
      normals.push(x || 0, y || 0, z || 0);
    } else if (line.startsWith('f ') || line.startsWith('f\t')) {
      const group = groups[groups.length - 1];
      const corners = line
        .slice(2)
        .trim()
        .split(/\s+/)
        .map((token) => {
          const [v, , vn] = token.split('/');
          const position = objIndex(v, positions.length / 3);
          const normal = vn ? objIndex(vn, normals.length / 3) : -1;
          return [position, normal] as const;
        })
        .filter(([position]) => position >= 0);
      for (let index = 1; index + 1 < corners.length; index++) {
        for (const [position, normal] of [
          corners[0],
          corners[index],
          corners[index + 1],
        ]) {
          if (normal < 0) group.hasAllNormals = false;
          group.corners.push(position, normal);
        }
      }
    } else if (/^[og](\s|$)/.test(line)) {
      const groupName = line.slice(1).trim();
      // The first declaration names the implicit object (OBJLoader does the same).
      if (!declared) groups[0].name = groupName;
      else groups.push({ name: groupName, corners: [], hasAllNormals: true });
      declared = true;
    }
  }

  const glb = new GlbBuilder();
  const roots: number[] = [];
  for (const group of groups) {
    if (!group.corners.length) continue;
    const vertexOf = new Map<number, number>();
    const groupPositions: number[] = [];
    const groupNormals: number[] = [];
    const triangles: number[] = [];
    const normalCount = normals.length / 3 + 1;
    for (let corner = 0; corner < group.corners.length; corner += 2) {
      const position = group.corners[corner];
      const normal = group.hasAllNormals ? group.corners[corner + 1] : -1;
      const key = position * normalCount + normal + 1;
      let vertex = vertexOf.get(key);
      if (vertex === undefined) {
        vertex = groupPositions.length / 3;
        vertexOf.set(key, vertex);
        groupPositions.push(
          positions[position * 3],
          positions[position * 3 + 1],
          positions[position * 3 + 2],
        );
        if (normal >= 0)
          groupNormals.push(
            ...unit(
              normals[normal * 3],
              normals[normal * 3 + 1],
              normals[normal * 3 + 2],
            ),
          );
      }
      triangles.push(vertex);
    }
    const nodeName = group.name || `${name}_${roots.length + 1}`;
    const mesh = glb.mesh(nodeName, [
      primitive(
        glb,
        new Float32Array(groupPositions),
        group.hasAllNormals ? new Float32Array(groupNormals) : undefined,
        triangles,
      ),
    ]);
    roots.push(glb.node({ name: nodeName, mesh } satisfies GltfNode));
  }
  if (!roots.length) throw new Error('The OBJ file has no faces');
  return glb.write(undefined, roots);
}

/** 1-based OBJ index (negative counts back from the last vertex) to 0-based; -1 when invalid. */
function objIndex(token: string | undefined, count: number): number {
  const value = Number.parseInt(token ?? '', 10);
  if (!Number.isFinite(value) || value === 0) return -1;
  const index = value > 0 ? value - 1 : count + value;
  return index >= 0 && index < count ? index : -1;
}

function unit(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function primitive(
  glb: GlbBuilder,
  positions: Float32Array,
  normals: Float32Array | undefined,
  triangles: number[],
) {
  const attributes: Record<string, number> = { POSITION: glb.vec3(positions) };
  if (normals) attributes.NORMAL = glb.vec3(normals);
  return {
    attributes,
    indices: glb.indices(Uint32Array.from(triangles)),
    material: glb.material(),
  };
}

/**
 * Merges identical positions (STL repeats every corner per triangle). An open
 * addressing table on the float bits: a few times faster than a string Map on
 * multi-million-triangle files.
 */
class VertexWelder {
  private data = new Float32Array(3 * 1024);
  private table = new Int32Array(2048).fill(-1);
  private readonly bits = new Uint32Array(3);
  private readonly floats = new Float32Array(this.bits.buffer);
  private count = 0;

  index(x: number, y: number, z: number): number {
    const { floats, bits } = this;
    floats[0] = x;
    floats[1] = y;
    floats[2] = z;
    const mask = this.table.length - 1;
    let slot =
      (Math.imul(bits[0], 73856093) ^
        Math.imul(bits[1], 19349663) ^
        Math.imul(bits[2], 83492791)) &
      mask;
    for (;;) {
      const found = this.table[slot];
      if (found < 0) break;
      if (
        this.data[found * 3] === floats[0] &&
        this.data[found * 3 + 1] === floats[1] &&
        this.data[found * 3 + 2] === floats[2]
      )
        return found;
      slot = (slot + 1) & mask;
    }
    const index = this.count++;
    if (index * 3 + 3 > this.data.length) {
      const grown = new Float32Array(this.data.length * 2);
      grown.set(this.data);
      this.data = grown;
    }
    this.data.set(floats, index * 3);
    this.table[slot] = index;
    if (this.count * 2 > this.table.length) this.rehash();
    return index;
  }

  positions(): Float32Array {
    return this.data.slice(0, this.count * 3);
  }

  private rehash() {
    this.table = new Int32Array(this.table.length * 2).fill(-1);
    const mask = this.table.length - 1;
    const { floats, bits } = this;
    for (let index = 0; index < this.count; index++) {
      floats.set(this.data.subarray(index * 3, index * 3 + 3));
      let slot =
        (Math.imul(bits[0], 73856093) ^
          Math.imul(bits[1], 19349663) ^
          Math.imul(bits[2], 83492791)) &
        mask;
      while (this.table[slot] >= 0) slot = (slot + 1) & mask;
      this.table[slot] = index;
    }
  }
}
