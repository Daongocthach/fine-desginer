import { isValidMeshFile } from './model-files';
import { objToGlb, stlToGlb } from './model-mesh-conversion';
import { modelPartTree } from './model-parts';

interface GlbJson {
  scenes: { nodes: number[] }[];
  nodes: { name: string; mesh?: number }[];
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number }[];
  }[];
  accessors: {
    count: number;
    componentType: number;
    min?: number[];
    max?: number[];
  }[];
}

function readGlb(glb: Uint8Array): { json: GlbJson; bin: Buffer } {
  const buffer = Buffer.from(glb);
  const length = buffer.readUInt32LE(12);
  const json = JSON.parse(
    buffer.subarray(20, 20 + length).toString('utf8'),
  ) as GlbJson;
  return { json, bin: buffer.subarray(20 + length + 8) };
}

/** Binary STL of a unit square in the XY plane (two triangles, six corners, four distinct). */
function squareStl(): Buffer {
  const corners = [
    [0, 0, 0, 1, 0, 0, 1, 1, 0],
    [0, 0, 0, 1, 1, 0, 0, 1, 2],
  ];
  const stl = Buffer.alloc(84 + corners.length * 50);
  stl.writeUInt32LE(corners.length, 80);
  corners.forEach((triangle, index) =>
    triangle.forEach((value, at) =>
      stl.writeFloatLE(value, 84 + index * 50 + 12 + at * 4),
    ),
  );
  return stl;
}

describe('stlToGlb', () => {
  it('welds shared corners, uses uint16 indices and turns Z-up to Y-up', () => {
    const glb = stlToGlb(squareStl(), 'plate');
    expect(isValidMeshFile('glb', glb)).toBe(true);
    const { json } = readGlb(glb);
    const primitive = json.meshes[0].primitives[0];
    const position = json.accessors[primitive.attributes.POSITION];
    expect(position.count).toBe(4);
    expect(primitive.attributes.NORMAL).toBeUndefined(); // shaded flat by the viewer
    expect(json.accessors[primitive.indices]).toMatchObject({
      count: 6,
      componentType: 5123,
    });
    // STL z (up to 2) becomes glTF y; STL y becomes -z.
    expect(position.max).toEqual([1, 2, 0]);
    expect(position.min).toEqual([0, 0, -1]);
    // One mesh part named after the model, as the STL viewer showed it.
    expect(modelPartTree('glb', glb, 'plate')).toEqual([
      { key: '0', name: 'plate', isMesh: true, children: [] },
    ]);
  });

  it('reads ASCII STL', () => {
    const text =
      'solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid a\n';
    const { json } = readGlb(stlToGlb(Buffer.from(text), 'a'));
    expect(
      json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count,
    ).toBe(3);
  });

  it('rejects a file without triangles', () => {
    expect(() => stlToGlb(Buffer.from('solid a\nendsolid a\n'), 'a')).toThrow(
      'no triangles',
    );
  });
});

describe('objToGlb', () => {
  const obj = [
    'v 0 0 0',
    'v 1 0 0',
    'v 1 1 0',
    'v 0 1 0',
    'vn 0 0 2',
    'o base',
    'f 1//1 2//1 3//1 4//1',
    'g arm',
    'f -4 -3 -2',
    'o empty',
  ].join('\n');

  it('keeps one named part per object, fans polygons and normalises normals', () => {
    const glb = objToGlb(Buffer.from(obj), 'robot');
    const { json, bin } = readGlb(glb);
    expect(json.scenes[0].nodes.map((index) => json.nodes[index].name)).toEqual(
      ['base', 'arm'],
    );
    const base = json.meshes[0].primitives[0];
    expect(json.accessors[base.indices].count).toBe(6); // quad → two triangles
    expect(json.accessors[base.attributes.POSITION].count).toBe(4);
    expect(base.attributes.NORMAL).toBeDefined();
    const normalView = json.accessors[base.attributes.NORMAL] as unknown as {
      bufferView: number;
    };
    const views = (json as unknown as { bufferViews: { byteOffset: number }[] })
      .bufferViews;
    expect(
      bin.readFloatLE(views[normalView.bufferView].byteOffset + 8),
    ).toBeCloseTo(1);
    // Faces without normals get none (flat shading).
    expect(json.meshes[1].primitives[0].attributes.NORMAL).toBeUndefined();
    expect(modelPartTree('glb', glb, 'robot').map((part) => part.name)).toEqual(
      ['base', 'arm'],
    );
  });

  it('rejects a file without faces', () => {
    expect(() => objToGlb(Buffer.from('v 0 0 0\n'), 'a')).toThrow('no faces');
  });
});
