import type { CadFormat } from './model-conversion';

/** Mesh formats stored and served as they are. */
export type MeshFormat = 'glb' | 'stl' | 'obj';

export const MESH_FORMATS: Record<
  MeshFormat,
  { extension: string; mimeType: string }
> = {
  glb: { extension: '.glb', mimeType: 'model/gltf-binary' },
  stl: { extension: '.stl', mimeType: 'model/stl' },
  obj: { extension: '.obj', mimeType: 'model/obj' },
};

const CAD_EXTENSIONS: Record<string, CadFormat> = {
  '.stp': 'step',
  '.step': 'step',
  '.igs': 'iges',
  '.iges': 'iges',
  '.brep': 'brep',
};
const MESH_EXTENSIONS: Record<string, MeshFormat> = {
  '.glb': 'glb',
  '.stl': 'stl',
  '.obj': 'obj',
};

function extensionOf(fileName: string) {
  const match = /\.[A-Za-z0-9]{1,8}$/.exec(fileName.trim());
  return match ? match[0].toLowerCase() : '';
}

export function cadFormatOf(fileName: string): CadFormat | undefined {
  return CAD_EXTENSIONS[extensionOf(fileName)];
}

export function meshFormatOf(fileName: string): MeshFormat | undefined {
  return MESH_EXTENSIONS[extensionOf(fileName)];
}

function isText(content: Uint8Array, limit = 64 * 1024) {
  const end = Math.min(content.length, limit);
  for (let index = 0; index < end; index++)
    if (content[index] === 0) return false;
  return true;
}

/**
 * Checks that the bytes really are the mesh format the name claims: GLB magic
 * and length, binary STL triangle count or ASCII STL, text OBJ with vertices.
 */
export function isValidMeshFile(
  format: MeshFormat,
  content: Uint8Array,
): boolean {
  const view = new DataView(
    content.buffer,
    content.byteOffset,
    content.byteLength,
  );
  if (format === 'glb') {
    return (
      content.length >= 20 &&
      view.getUint32(0, true) === 0x46546c67 &&
      view.getUint32(4, true) === 2 &&
      view.getUint32(8, true) === content.length
    );
  }
  if (format === 'stl') {
    if (
      content.length >= 84 &&
      84 + view.getUint32(80, true) * 50 === content.length
    )
      return true;
    const head = Buffer.from(content.subarray(0, 1024))
      .toString('latin1')
      .trimStart()
      .toLowerCase();
    return (
      isText(content) && head.startsWith('solid') && head.includes('facet')
    );
  }
  if (!isText(content)) return false;
  return /^\s*v\s+[-+.\d]/m.test(
    Buffer.from(content.subarray(0, 1024 * 1024)).toString('latin1'),
  );
}

/** The CAD headers: STEP (ISO-10303-21), IGES (column 73 = 'S') and BREP (CASCADE topology). */
export function isValidCadFile(
  format: CadFormat,
  content: Uint8Array,
): boolean {
  if (!isText(content)) return false;
  const head = Buffer.from(content.subarray(0, 4096)).toString('latin1');
  if (format === 'step') return head.trimStart().startsWith('ISO-10303-21');
  if (format === 'iges') return head.length >= 80 && head[72] === 'S';
  return head.includes('CASCADE Topology');
}
