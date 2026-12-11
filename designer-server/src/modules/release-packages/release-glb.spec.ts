import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { compressReleaseGlb } from './release-glb';

/** GLB with a named parent/child pair and `vertices` vertices. */
async function sampleGlb(vertices: number): Promise<Buffer> {
  const document = new Document();
  const buffer = document.createBuffer();
  const positions = new Float32Array(vertices * 3);
  // A grid, as in CAD meshes: regular data that compresses.
  for (let i = 0; i < vertices; i++)
    positions.set([(i % 100) * 0.01, Math.floor(i / 100) * 0.01, 0], i * 3);
  const indices = new Uint32Array(vertices);
  for (let i = 0; i < vertices; i++) indices[i] = vertices - 1 - i;
  const primitive = document
    .createPrimitive()
    .setAttribute(
      'POSITION',
      document
        .createAccessor()
        .setType('VEC3')
        .setArray(positions)
        .setBuffer(buffer),
    )
    .setIndices(
      document
        .createAccessor()
        .setType('SCALAR')
        .setArray(indices)
        .setBuffer(buffer),
    );
  const mesh = document.createMesh('arm-mesh').addPrimitive(primitive);
  const child = document
    .createNode('gripper')
    .setMesh(mesh)
    .setTranslation([0, 2, 0]);
  const parent = document
    .createNode('arm')
    .setTranslation([1, 0, 0])
    .addChild(child);
  document.createScene().addChild(parent);
  return Buffer.from(await new NodeIO().writeBinary(document));
}

async function readGlb(content: Buffer) {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  return io.readBinary(new Uint8Array(content));
}

describe('compressReleaseGlb', () => {
  it('compresses with meshopt and keeps nodes and vertex data', async () => {
    const original = await sampleGlb(30000);
    const compressed = await compressReleaseGlb(original);
    expect(compressed.length).toBeLessThan(original.length);

    const before = (await readGlb(original)).getRoot();
    const after = (await readGlb(compressed)).getRoot();
    expect(
      after.listExtensionsUsed().map((ext) => ext.extensionName),
    ).toContain('EXT_meshopt_compression');
    const describe = (root: typeof before) =>
      root.listNodes().map((node) => ({
        name: node.getName(),
        translation: node.getTranslation(),
        children: node.listChildren().map((c) => c.getName()),
      }));
    expect(describe(after)).toEqual(describe(before));

    // Same triangles (the vertex order may change): compare sorted corners.
    const corners = (root: typeof before) => {
      const primitive = root.listMeshes()[0].listPrimitives()[0];
      const position = primitive.getAttribute('POSITION')!;
      const index = primitive.getIndices()!;
      const result: string[] = [];
      for (let i = 0; i < index.getCount(); i++)
        result.push(position.getElement(index.getScalar(i), []).join(','));
      return result.sort();
    };
    expect(corners(after)).toEqual(corners(before));
  });

  it('keeps small and unreadable files as they are', async () => {
    const small = await sampleGlb(12);
    expect(await compressReleaseGlb(small)).toBe(small);
    const garbage = Buffer.alloc(100 * 1024, 7);
    expect(await compressReleaseGlb(garbage)).toBe(garbage);
  });
});
