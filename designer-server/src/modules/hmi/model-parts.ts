import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import type { MeshFormat } from './model-files';

/**
 * Node of a model's part tree, as the designer's viewer (three.js) builds it.
 * `key` is the child index path from the loaded root ("0/2/1"); widget
 * bindings address a part by it (`part_0_2_1_spin`), so the walk below mirrors
 * the three.js loaders exactly, not the file's own hierarchy.
 */
export interface ModelPart {
  key: string;
  name: string;
  /** True for nodes that draw triangles (three.js `Mesh`). */
  isMesh: boolean;
  children: ModelPart[];
}

export interface PartNode {
  name: string;
  isMesh: boolean;
  children: PartNode[];
  /** glTF node whose transform this object carries (GLB only). */
  node?: number;
  /** Mesh primitive this object draws (GLB only). */
  draw?: { mesh: number; primitive: number };
}

/** Part tree of a stored model file; `name` is the asset name (STL has none of its own). */
export async function readModelParts(
  file: string,
  format: MeshFormat,
  name: string,
): Promise<ModelPart[]> {
  if (format === 'stl') return stlPartTree(name);
  if (format === 'glb') return glbPartTree(await readGlbJson(file));
  const reader = new ObjPartReader();
  const lines = createInterface({
    input: createReadStream(file, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) reader.line(line);
  return reader.parts();
}

/** Part tree of a model held in memory (right after upload or conversion). */
export function modelPartTree(
  format: MeshFormat,
  content: Uint8Array,
  name: string,
): ModelPart[] {
  if (format === 'stl') return stlPartTree(name);
  if (format === 'glb') return glbPartTree(glbJson(content));
  const reader = new ObjPartReader();
  for (const line of Buffer.from(
    content.buffer,
    content.byteOffset,
    content.byteLength,
  )
    .toString('utf8')
    .split(/\r?\n/))
    reader.line(line);
  return reader.parts();
}

/** STLLoader returns one mesh, named after the model by the viewer. */
function stlPartTree(name: string): ModelPart[] {
  return withKeys([{ name, isMesh: true, children: [] }]);
}

/* ------------------------------------------------------------------ GLB */

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;

export function glbJson(content: Uint8Array): unknown {
  const view = new DataView(
    content.buffer,
    content.byteOffset,
    content.byteLength,
  );
  if (
    content.byteLength < 20 ||
    view.getUint32(0, true) !== GLB_MAGIC ||
    view.getUint32(16, true) !== GLB_JSON_CHUNK
  ) {
    throw new Error('Not a GLB file');
  }
  const length = view.getUint32(12, true);
  return JSON.parse(
    Buffer.from(content.buffer, content.byteOffset + 20, length).toString(
      'utf8',
    ),
  );
}

/** Reads only the JSON chunk: GLB files can be hundreds of megabytes. */
async function readGlbJson(file: string): Promise<unknown> {
  const handle = await open(file, 'r');
  try {
    const header = Buffer.alloc(20);
    await handle.read(header, 0, 20, 0);
    if (
      header.readUInt32LE(0) !== GLB_MAGIC ||
      header.readUInt32LE(16) !== GLB_JSON_CHUNK
    )
      throw new Error('Not a GLB file');
    const json = Buffer.alloc(header.readUInt32LE(12));
    await handle.read(json, 0, json.length, 20);
    return JSON.parse(json.toString('utf8'));
  } finally {
    await handle.close();
  }
}

interface GltfJson {
  scene?: number;
  scenes?: { name?: string; nodes?: number[] }[];
  nodes?: {
    name?: string;
    mesh?: number;
    camera?: number;
    children?: number[];
    extensions?: { KHR_lights_punctual?: { light?: number } };
  }[];
  meshes?: { name?: string; primitives?: { mode?: number }[] }[];
  cameras?: { name?: string }[];
  skins?: { joints?: number[] }[];
  extensions?: { KHR_lights_punctual?: { lights?: { name?: string }[] } };
}

/** glTF primitive modes three.js draws as `Mesh` (triangles, strip, fan). */
const TRIANGLE_MODES = new Set([4, 5, 6]);

/**
 * Mirrors GLTFLoader (three r186): a scene is a Group of its root nodes; a
 * node with one object (mesh, camera, light) becomes that object, with more it
 * becomes a Group holding them; a mesh of several primitives is a Group of one
 * Mesh per primitive; child nodes come after those. Names are sanitised and
 * made unique like `createUniqueName`: node names first (depth first), mesh
 * names as the meshes load. A mesh, camera or light used by several nodes is
 * cloned for each, named `<name>_instance_<n>` (`_getNodeRef`).
 */
function glbPartTree(raw: unknown): ModelPart[] {
  return withKeys(glbObjectTree(raw));
}

/** Objects GLTFLoader builds for a GLB (see `glbPartTree`), with their node and primitive. */
export function glbObjectTree(raw: unknown): PartNode[] {
  const json = raw as GltfJson;
  const nodes = json.nodes ?? [];
  const scene = json.scenes?.[json.scene ?? 0];
  if (!scene) return [];
  const used = new Map<string, number>();
  const unique = (name: string) => {
    const clean = name.replace(/\s/g, '_').replace(/[[\].:/]/g, '');
    const count = used.get(clean);
    used.set(clean, count === undefined ? 0 : count + 1);
    return count === undefined ? clean : `${clean}_${count + 1}`;
  };
  const bones = new Set(
    (json.skins ?? []).flatMap((skin) => skin.joints ?? []),
  );
  if (scene.name) unique(scene.name);
  const nodeNames = new Map<number, string>();
  const reserve = (index: number, seen: Set<number>) => {
    if (seen.has(index) || !nodes[index]) return;
    seen.add(index);
    if (nodes[index].name) nodeNames.set(index, unique(nodes[index].name));
    for (const child of nodes[index].children ?? []) reserve(child, seen);
  };
  const reserved = new Set<number>();
  for (const index of scene.nodes ?? []) reserve(index, reserved);

  // Uses are counted over all nodes, as GLTFLoader's `_markDefs` does.
  const refs = new Map<string, number>();
  const uses = new Map<string, number>();
  const lightOf = (index: number) =>
    nodes[index]?.extensions?.KHR_lights_punctual?.light;
  nodes.forEach((node, index) => {
    if (node.mesh !== undefined)
      refs.set(`m${node.mesh}`, (refs.get(`m${node.mesh}`) ?? 0) + 1);
    if (node.camera !== undefined)
      refs.set(`c${node.camera}`, (refs.get(`c${node.camera}`) ?? 0) + 1);
    const light = lightOf(index);
    if (light !== undefined)
      refs.set(`l${light}`, (refs.get(`l${light}`) ?? 0) + 1);
  });
  const instance = (ref: string, object: PartNode): PartNode => {
    if ((refs.get(ref) ?? 0) <= 1) return object;
    const use = uses.get(ref) ?? 0;
    uses.set(ref, use + 1);
    return { ...object, name: `${object.name}_instance_${use}` };
  };

  const meshNames = new Map<number, string[]>();
  const meshObject = (index: number): PartNode => {
    const definition = json.meshes?.[index];
    const primitives = definition?.primitives ?? [];
    if (!meshNames.has(index))
      meshNames.set(
        index,
        primitives.map(() => unique(definition?.name || `mesh_${index}`)),
      );
    const names = meshNames.get(index)!;
    const meshes = primitives.map((primitive, i): PartNode => {
      const isMesh = TRIANGLE_MODES.has(primitive.mode ?? 4);
      return {
        name: names[i],
        isMesh,
        children: [],
        ...(isMesh ? { draw: { mesh: index, primitive: i } } : {}),
      };
    });
    return meshes.length === 1
      ? meshes[0]
      : { name: '', isMesh: false, children: meshes };
  };
  const nodeObject = (index: number, path: Set<number>): PartNode => {
    const definition = nodes[index] ?? {};
    const objects: PartNode[] = [];
    if (definition.mesh !== undefined)
      objects.push(
        instance(`m${definition.mesh}`, meshObject(definition.mesh)),
      );
    if (definition.camera !== undefined) {
      const camera = {
        name: json.cameras?.[definition.camera]?.name ?? '',
        isMesh: false,
        children: [],
      };
      objects.push(instance(`c${definition.camera}`, camera));
    }
    const light = lightOf(index);
    if (light !== undefined) {
      const lightName =
        json.extensions?.KHR_lights_punctual?.lights?.[light]?.name;
      objects.push(
        instance(`l${light}`, {
          name: lightName || `light_${light}`,
          isMesh: false,
          children: [],
        }),
      );
    }
    const node: PartNode =
      !bones.has(index) && objects.length === 1
        ? objects[0]
        : { name: '', isMesh: false, children: objects };
    if (definition.name) node.name = nodeNames.get(index) ?? definition.name;
    node.node = index;
    const inside = new Set(path).add(index);
    for (const child of definition.children ?? [])
      if (!inside.has(child)) node.children.push(nodeObject(child, inside));
    return node;
  };
  return (scene.nodes ?? []).map((index) => nodeObject(index, new Set()));
}

/* ------------------------------------------------------------------ OBJ */

interface ObjObject {
  name: string;
  fromDeclaration: boolean;
  type: 'Mesh' | 'Line' | 'Points';
  hasGeometry: boolean;
}

/**
 * Mirrors OBJLoader: every `o`/`g` line starts an object (the first one
 * renames the implicit object), objects without faces, lines or points are
 * dropped, and the rest are the root Group's children in file order. A file
 * with vertices only is one point cloud.
 */
class ObjPartReader {
  private readonly objects: ObjObject[] = [
    { name: '', fromDeclaration: false, type: 'Mesh', hasGeometry: false },
  ];
  private hasVertices = false;

  line(raw: string) {
    const line = raw.trimStart();
    const first = line[0];
    const current = this.objects[this.objects.length - 1];
    if (first === 'v') {
      if (line[1] === ' ' || line[1] === '\t') this.hasVertices = true;
    } else if (first === 'f') {
      current.hasGeometry = true;
    } else if (first === 'l' || first === 'p') {
      current.hasGeometry = true;
      current.type = first === 'l' ? 'Line' : 'Points';
    } else if (first === 'o' || first === 'g') {
      const name = line.slice(1).trim();
      if (!current.fromDeclaration) {
        current.name = name;
        current.fromDeclaration = true;
      } else {
        this.objects.push({
          name,
          fromDeclaration: true,
          type: 'Mesh',
          hasGeometry: false,
        });
      }
    }
  }

  parts(): ModelPart[] {
    const hasPrimitives = !(
      this.objects.length === 1 && !this.objects[0].hasGeometry
    );
    if (!hasPrimitives)
      return this.hasVertices
        ? withKeys([{ name: '', isMesh: false, children: [] }])
        : [];
    return withKeys(
      this.objects
        .filter((object) => object.hasGeometry)
        .map((object) => ({
          name: object.name,
          isMesh: object.type === 'Mesh',
          children: [],
        })),
    );
  }
}

/* ------------------------------------------------------------------ keys */

/** Adds keys and the viewer's fallback names ("Mesh"/"Group"). */
function withKeys(roots: PartNode[]): ModelPart[] {
  const walk = (node: PartNode, key: string): ModelPart => ({
    key,
    name: node.name || (node.isMesh ? 'Mesh' : 'Group'),
    isMesh: node.isMesh,
    children: node.children.map((child, index) =>
      walk(child, `${key}/${index}`),
    ),
  });
  return roots.map((node, index) => walk(node, String(index)));
}

/** Part values a tag can drive; binding property `part_<key with _>_<property>`. */
export const MODEL_PART_PROPERTIES = [
  'color',
  'visible',
  'angle',
  'spin',
  'move',
  'opacity',
  'blink',
] as const;
export type ModelPartProperty = (typeof MODEL_PART_PROPERTIES)[number];

/** Binding names are limited to 60 characters (`PROP_NAME_RE`), so deep parts cannot be bound. */
export function partBindingProperty(
  key: string,
  property: ModelPartProperty,
): string | undefined {
  if (!/^\d+(\/\d+)*$/.test(key)) return undefined;
  const name = `part_${key.replaceAll('/', '_')}_${property}`;
  return name.length <= 60 ? name : undefined;
}

export function parsePartBindingProperty(
  property: string,
): { key: string; property: ModelPartProperty } | undefined {
  const match =
    /^part_(\d+(?:_\d+)*)_(color|visible|angle|spin|move|opacity|blink)$/.exec(
      property,
    );
  return match
    ? {
        key: match[1].replaceAll('_', '/'),
        property: match[2] as ModelPartProperty,
      }
    : undefined;
}
