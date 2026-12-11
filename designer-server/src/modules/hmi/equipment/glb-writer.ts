import type { EquipmentNode } from './equipment-types';
import type { Vec3 } from './mesh';

const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;

interface GltfNode {
  name: string;
  translation?: number[];
  mesh?: number;
  children?: number[];
}

/** sRGB `#rrggbb` to the linear factors glTF expects. */
function linearColor(hex: string | undefined): number[] {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')?.[1] ?? 'b0b7c3';
  return [0, 2, 4]
    .map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255)
    .map((c) =>
      Number(
        (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(5),
      ),
    )
    .concat(1);
}

/** World origin of every node by name (sum of the `at` of its path). */
export function nodeOrigins(root: EquipmentNode): Map<string, Vec3> {
  const origins = new Map<string, Vec3>();
  const walk = (node: EquipmentNode, parent: Vec3) => {
    const at = node.at ?? [0, 0, 0];
    const origin: Vec3 = [
      parent[0] + at[0],
      parent[1] + at[1],
      parent[2] + at[2],
    ];
    origins.set(node.name, origin);
    node.children?.forEach((child) => walk(child, origin));
  };
  walk(root, [0, 0, 0]);
  return origins;
}

/**
 * Binary glTF of a node tree: one mesh with one primitive per drawing node,
 * one material per finish. `extras` go on the asset (generator settings).
 */
export function writeGlb(
  root: EquipmentNode,
  extras: Record<string, unknown> = {},
): Uint8Array {
  const chunks: Buffer[] = [];
  let byteLength = 0;
  const bufferViews: Record<string, number>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const meshes: Record<string, unknown>[] = [];
  const materials: Record<string, unknown>[] = [];
  const materialIds = new Map<string, number>();
  const nodes: GltfNode[] = [];

  const view = (data: Buffer, target: number) => {
    chunks.push(data);
    const padding = (4 - (data.length % 4)) % 4;
    if (padding) chunks.push(Buffer.alloc(padding));
    bufferViews.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: data.length,
      target,
    });
    byteLength += data.length + padding;
    return bufferViews.length - 1;
  };

  const material = (node: EquipmentNode) => {
    const factors = linearColor(node.color);
    const opacity = Math.min(Math.max(node.opacity ?? 1, 0), 1);
    factors[3] = opacity;
    const metal = node.metal ?? 0.2;
    const rough = node.rough ?? 0.6;
    const key = JSON.stringify([factors, metal, rough]);
    let id = materialIds.get(key);
    if (id === undefined) {
      id = materials.length;
      materials.push({
        name: `${node.name}_finish`,
        doubleSided: true,
        ...(opacity < 1 ? { alphaMode: 'BLEND' } : {}),
        pbrMetallicRoughness: {
          baseColorFactor: factors,
          metallicFactor: metal,
          roughnessFactor: rough,
        },
      });
      materialIds.set(key, id);
    }
    return id;
  };

  const addMesh = (node: EquipmentNode) => {
    const mesh = node.mesh!;
    const count = mesh.p.length / 3;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < mesh.p.length; v++) {
      min[v % 3] = Math.min(min[v % 3], mesh.p[v]);
      max[v % 3] = Math.max(max[v % 3], mesh.p[v]);
    }
    const position = view(
      Buffer.from(new Float32Array(mesh.p).buffer),
      ARRAY_BUFFER,
    );
    const normal = view(
      Buffer.from(new Float32Array(mesh.n).buffer),
      ARRAY_BUFFER,
    );
    const short = count <= 65535;
    const indices = view(
      Buffer.from(
        (short ? new Uint16Array(mesh.i) : new Uint32Array(mesh.i)).buffer,
      ),
      ELEMENT_ARRAY_BUFFER,
    );
    accessors.push(
      {
        bufferView: position,
        componentType: FLOAT,
        count,
        type: 'VEC3',
        min,
        max,
      },
      { bufferView: normal, componentType: FLOAT, count, type: 'VEC3' },
      {
        bufferView: indices,
        componentType: short ? UNSIGNED_SHORT : UNSIGNED_INT,
        count: mesh.i.length,
        type: 'SCALAR',
      },
    );
    const base = accessors.length - 3;
    meshes.push({
      name: node.name,
      primitives: [
        {
          attributes: { POSITION: base, NORMAL: base + 1 },
          indices: base + 2,
          material: material(node),
        },
      ],
    });
    return meshes.length - 1;
  };

  const addNode = (node: EquipmentNode): number => {
    const index = nodes.length;
    const out: GltfNode = { name: node.name };
    nodes.push(out);
    if (node.at && node.at.some((value) => value !== 0))
      out.translation = [...node.at];
    if (node.mesh?.i.length) out.mesh = addMesh(node);
    if (node.children?.length) out.children = node.children.map(addNode);
    return index;
  };
  addNode(root);

  const bin = Buffer.concat(chunks);
  const json = {
    asset: {
      version: '2.0',
      generator: 'FineDesign equipment generator',
      extras,
    },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPadding = (4 - (text.length % 4)) % 4;
  if (jsonPadding)
    text = Buffer.concat([text, Buffer.alloc(jsonPadding, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const chunk = (length: number, type: number) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(length, 0);
    head.writeUInt32LE(type, 4);
    return head;
  };
  return new Uint8Array(
    Buffer.concat([
      header,
      chunk(text.length, 0x4e4f534a),
      text,
      chunk(bin.length, 0x004e4942),
      bin,
    ]),
  );
}
