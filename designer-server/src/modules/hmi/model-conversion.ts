/** CAD formats converted to GLB on upload. Mesh formats (GLB, STL, OBJ) are stored as they are. */
export type CadFormat = 'step' | 'iges' | 'brep';

/** Triangulation detail: higher is smoother and heavier. */
export type CadQuality = 'low' | 'medium' | 'high';

const DEFLECTION: Record<CadQuality, { linear: number; angular: number }> = {
  low: { linear: 0.004, angular: 0.8 },
  medium: { linear: 0.001, angular: 0.5 },
  high: { linear: 0.0003, angular: 0.25 },
};

type Rgb = [number, number, number];

/** Result of occt-import-js `ReadFile` (see its README). */
export interface OcctResult {
  success: boolean;
  root: OcctNode;
  meshes: OcctMesh[];
}

interface OcctNode {
  name: string;
  meshes: number[];
  children: OcctNode[];
}

interface OcctMesh {
  name: string;
  color?: Rgb;
  brep_faces?: Array<{ first: number; last: number; color: Rgb | null }>;
  attributes: { position: { array: number[] }; normal?: { array: number[] } };
  index: { array: number[] };
}

interface Occt {
  ReadFile(
    format: CadFormat,
    content: Uint8Array,
    params: Record<string, unknown> | null,
  ): OcctResult;
}

const DEFAULT_COLOR: Rgb = [0.72, 0.75, 0.8];
const GL_FLOAT = 5126;
const GL_UNSIGNED_SHORT = 5123;
const GL_UNSIGNED_INT = 5125;
const GL_ARRAY_BUFFER = 34962;
const GL_ELEMENT_ARRAY_BUFFER = 34963;

let occtPromise: Promise<Occt> | undefined;

type OcctFactory = (overrides: {
  print: () => void;
  printErr: () => void;
}) => Promise<Occt>;

function loadOcct(): Promise<Occt> {
  if (!occtPromise) {
    // OpenCascade prints parser messages to stdout; failures surface as the result instead.
    const quiet = { print: () => undefined, printErr: () => undefined };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const createOcct = require('occt-import-js') as OcctFactory;
    occtPromise = createOcct(quiet);
  }
  return occtPromise;
}

/** STEP/IGES colours are sRGB; glTF base colours are linear. */
function srgbToLinear(value: number) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function colorKey(color: Rgb) {
  return color.map((value) => Math.round(value * 1000)).join(',');
}

export interface GltfNode {
  name: string;
  mesh?: number;
  children?: number[];
}

/** Minimal glTF 2.0 writer: one binary buffer, float positions/normals, uint16 or uint32 indices. */
export class GlbBuilder {
  private readonly nodes: GltfNode[] = [];
  private readonly meshes: Array<{
    name: string;
    primitives: Array<{
      attributes: Record<string, number>;
      indices: number;
      material: number;
    }>;
  }> = [];
  private readonly materials: Array<Record<string, unknown>> = [];
  private readonly materialIndex = new Map<string, number>();
  private readonly accessors: Array<Record<string, unknown>> = [];
  private readonly bufferViews: Array<Record<string, unknown>> = [];
  private readonly chunks: Buffer[] = [];
  private byteLength = 0;

  private addView(
    data: Float32Array | Uint32Array | Uint16Array,
    target: number,
  ) {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    this.bufferViews.push({
      buffer: 0,
      byteOffset: this.byteLength,
      byteLength: bytes.length,
      target,
    });
    // Padded so the next view starts 4-byte aligned (uint16 indices can end mid-word).
    const padding = (4 - (bytes.length % 4)) % 4;
    this.chunks.push(
      padding ? Buffer.concat([bytes, Buffer.alloc(padding)]) : bytes,
    );
    this.byteLength += bytes.length + padding;
    return this.bufferViews.length - 1;
  }

  vec3(values: Float32Array) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < values.length; index++) {
      const axis = index % 3;
      if (values[index] < min[axis]) min[axis] = values[index];
      if (values[index] > max[axis]) max[axis] = values[index];
    }
    this.accessors.push({
      bufferView: this.addView(values, GL_ARRAY_BUFFER),
      componentType: GL_FLOAT,
      count: values.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    return this.accessors.length - 1;
  }

  /** Indices as uint16 when every vertex fits (half the size), uint32 otherwise. */
  indices(values: Uint32Array) {
    let max = 0;
    for (const value of values) if (value > max) max = value;
    const short = max < 0xffff;
    const data = short ? Uint16Array.from(values) : values;
    this.accessors.push({
      bufferView: this.addView(data, GL_ELEMENT_ARRAY_BUFFER),
      componentType: short ? GL_UNSIGNED_SHORT : GL_UNSIGNED_INT,
      count: values.length,
      type: 'SCALAR',
    });
    return this.accessors.length - 1;
  }

  material(color: Rgb = DEFAULT_COLOR) {
    const key = colorKey(color);
    let index = this.materialIndex.get(key);
    if (index === undefined) {
      index = this.materials.length;
      this.materials.push({
        name: `color_${index + 1}`,
        pbrMetallicRoughness: {
          baseColorFactor: [
            srgbToLinear(color[0]),
            srgbToLinear(color[1]),
            srgbToLinear(color[2]),
            1,
          ],
          metallicFactor: 0.1,
          roughnessFactor: 0.6,
        },
        doubleSided: true,
      });
      this.materialIndex.set(key, index);
    }
    return index;
  }

  mesh(
    name: string,
    primitives: Array<{
      attributes: Record<string, number>;
      indices: number;
      material: number;
    }>,
  ) {
    this.meshes.push({ name, primitives });
    return this.meshes.length - 1;
  }

  node(node: GltfNode) {
    this.nodes.push(node);
    return this.nodes.length - 1;
  }

  /** `sceneName` undefined leaves the scene unnamed, so it does not take a part's name. */
  write(
    sceneName: string | undefined,
    rootNodes: number | number[],
  ): Uint8Array {
    const json = {
      asset: { version: '2.0', generator: 'FINE Designer' },
      scene: 0,
      scenes: [
        {
          ...(sceneName ? { name: sceneName } : {}),
          nodes: Array.isArray(rootNodes) ? rootNodes : [rootNodes],
        },
      ],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{ byteLength: this.byteLength }],
    };
    const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
    const jsonPadded = Buffer.concat([
      jsonBytes,
      Buffer.alloc((4 - (jsonBytes.length % 4)) % 4, 0x20),
    ]);
    const binPadded = Buffer.concat(this.chunks);
    const header = Buffer.alloc(12);
    const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
    header.writeUInt32LE(0x46546c67, 0); // glTF
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(total, 8);
    const chunkHeader = (length: number, type: number) => {
      const buffer = Buffer.alloc(8);
      buffer.writeUInt32LE(length, 0);
      buffer.writeUInt32LE(type, 4);
      return buffer;
    };
    return Buffer.concat([
      header,
      chunkHeader(jsonPadded.length, 0x4e4f534a),
      jsonPadded,
      chunkHeader(binPadded.length, 0x004e4942),
      binPadded,
    ]);
  }
}

/**
 * Builds a GLB from the occt-import-js result: one glTF node per assembly node
 * (names kept, so parts can be picked in the designer), one primitive per face
 * colour, metres, CAD axes unchanged.
 */
export function occtResultToGlb(
  result: OcctResult,
  sceneName: string,
): Uint8Array {
  const glb = new GlbBuilder();

  const buildMesh = (source: OcctMesh, index: number): number | undefined => {
    const positions = source.attributes.position.array;
    const indices = source.index.array;
    if (!positions.length || !indices.length) return undefined;
    const position = glb.vec3(new Float32Array(positions));
    const normals = source.attributes.normal?.array;
    const normal =
      normals && normals.length === positions.length
        ? glb.vec3(new Float32Array(normals))
        : undefined;
    // Triangles grouped by face colour (faces without one use the mesh colour).
    const meshColor = source.color ?? DEFAULT_COLOR;
    const groups = new Map<string, { color: Rgb; triangles: number[] }>();
    const faces = source.brep_faces?.length
      ? source.brep_faces
      : [{ first: 0, last: indices.length / 3 - 1, color: null }];
    for (const face of faces) {
      const color = face.color ?? meshColor;
      const key = colorKey(color);
      const group = groups.get(key) ?? { color, triangles: [] };
      for (let triangle = face.first; triangle <= face.last; triangle++)
        group.triangles.push(triangle);
      groups.set(key, group);
    }
    const primitives = [...groups.values()].map((group) => {
      const groupIndices = new Uint32Array(group.triangles.length * 3);
      group.triangles.forEach((triangle, offset) => {
        groupIndices[offset * 3] = indices[triangle * 3];
        groupIndices[offset * 3 + 1] = indices[triangle * 3 + 1];
        groupIndices[offset * 3 + 2] = indices[triangle * 3 + 2];
      });
      const attributes: Record<string, number> = { POSITION: position };
      if (normal !== undefined) attributes.NORMAL = normal;
      return {
        attributes,
        indices: glb.indices(groupIndices),
        material: glb.material(group.color),
      };
    });
    return glb.mesh(source.name || `mesh_${index + 1}`, primitives);
  };

  const buildNode = (source: OcctNode, fallbackName: string): number => {
    const name = source.name || fallbackName;
    const meshes = source.meshes.filter(
      (meshIndex) => result.meshes[meshIndex],
    );
    // A node with a single mesh and no children is the part itself.
    if (meshes.length === 1 && !source.children.length) {
      return glb.node({
        name,
        mesh: buildMesh(result.meshes[meshes[0]], meshes[0]),
      });
    }
    const children: number[] = [];
    for (const meshIndex of meshes) {
      const mesh = buildMesh(result.meshes[meshIndex], meshIndex);
      if (mesh !== undefined)
        children.push(
          glb.node({
            name: result.meshes[meshIndex].name || `part_${meshIndex + 1}`,
            mesh,
          }),
        );
    }
    source.children.forEach((child, index) =>
      children.push(buildNode(child, `${name}_${index + 1}`)),
    );
    return glb.node({ name, ...(children.length ? { children } : {}) });
  };

  // STEP files wrap the product in unnamed empty roots; the product is the root part.
  let root = result.root;
  while (!root.name && !root.meshes.length && root.children.length === 1)
    root = root.children[0];
  // Coordinates stay as in the CAD file (Y-up or Z-up depending on the CAD
  // system); the widget's up axis setting turns Z-up models upright.
  return glb.write(sceneName, buildNode(root, sceneName));
}

/** Triangulates a STEP, IGES or BREP file and returns it as GLB. Throws when the file cannot be read. */
export async function convertCadToGlb(
  content: Uint8Array,
  format: CadFormat,
  quality: CadQuality,
  name: string,
): Promise<Uint8Array> {
  const occt = await loadOcct();
  const deflection = DEFLECTION[quality];
  const result = occt.ReadFile(format, content, {
    linearUnit: 'meter',
    linearDeflectionType: 'bounding_box_ratio',
    linearDeflection: deflection.linear,
    angularDeflection: deflection.angular,
  });
  if (
    !result?.success ||
    !result.meshes?.some((mesh) => mesh.index?.array?.length)
  ) {
    throw new Error('The CAD file contains no readable geometry');
  }
  return occtResultToGlb(result, name);
}
