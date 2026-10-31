import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { occtResultToGlb, type OcctResult } from './model-conversion';
import {
  modelPartTree,
  parsePartBindingProperty,
  partBindingProperty,
  readModelParts,
  type ModelPart,
} from './model-parts';

/** GLB with a JSON chunk only: the part tree never reads the binary chunk. */
function glb(json: unknown): Uint8Array {
  const text = Buffer.from(JSON.stringify(json));
  const chunk = Buffer.concat([
    text,
    Buffer.alloc((4 - (text.length % 4)) % 4, 0x20),
  ]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + chunk.length, 8);
  header.writeUInt32LE(chunk.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([header, chunk]);
}

/** "key name" lines, "*" for meshes, depth first. */
function flat(parts: ModelPart[]): string[] {
  return parts.flatMap((part) => [
    `${part.key} ${part.name}${part.isMesh ? ' *' : ''}`,
    ...flat(part.children),
  ]);
}

const primitive = (mode?: number) => ({
  attributes: { POSITION: 0 },
  ...(mode === undefined ? {} : { mode }),
});

/**
 * Expected trees were produced by three r186 GLTFLoader/OBJLoader on the same
 * files: keys must match the viewer, or bindings drive the wrong part.
 */
describe('model part tree', () => {
  it('builds the GLB tree as GLTFLoader does', () => {
    const json = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ name: 'Scene', nodes: [0, 3, 6] }],
      nodes: [
        { name: 'Line A', children: [1, 2] },
        { name: 'Motor', mesh: 0, children: [4] },
        { mesh: 1 },
        { name: 'Motor', mesh: 1, camera: 0 },
        { name: 'Fan.Blade', mesh: 2 },
        { name: 'unused' },
        {
          name: 'Pump: 1/2',
          mesh: 0,
          extensions: { KHR_lights_punctual: { light: 0 } },
        },
      ],
      meshes: [
        { name: 'body', primitives: [primitive(), primitive(4), primitive(1)] },
        { primitives: [primitive()] },
        { name: 'body', primitives: [primitive(5)] },
      ],
      cameras: [{ type: 'perspective' }],
      extensions: { KHR_lights_punctual: { lights: [{ type: 'point' }] } },
    };
    expect(flat(modelPartTree('glb', glb(json), 'x'))).toEqual([
      '0 Line_A',
      '0/0 Motor',
      '0/0/0 body *',
      '0/0/1 body_1 *',
      '0/0/2 body_2',
      '0/0/3 FanBlade *',
      '0/1 mesh_1_instance_0 *',
      '1 Motor_1',
      '1/0 mesh_1_instance_1 *',
      '1/1 Group',
      '2 Pump_12',
      '2/0 _instance_1',
      '2/0/0 body *',
      '2/0/1 body_1 *',
      '2/0/2 body_2',
      '2/1 light_0',
    ]);
  });

  it('keeps the part names of a converted CAD assembly', () => {
    const assembly: OcctResult = {
      success: true,
      root: {
        name: '',
        meshes: [],
        children: [
          {
            name: 'ASM',
            meshes: [],
            children: [
              { name: 'PLATE', meshes: [0], children: [] },
              { name: 'BRACKET', meshes: [1], children: [] },
            ],
          },
        ],
      },
      meshes: [
        {
          name: 'PLATE',
          attributes: { position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0] } },
          index: { array: [0, 1, 2] },
        },
        {
          name: 'BRACKET',
          brep_faces: [
            { first: 0, last: 0, color: null },
            { first: 1, last: 1, color: [0, 1, 0] },
          ],
          attributes: {
            position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0] },
          },
          index: { array: [0, 1, 2, 1, 3, 2] },
        },
      ],
    };
    expect(
      flat(modelPartTree('glb', occtResultToGlb(assembly, 'as1'), 'x')),
    ).toEqual([
      '0 ASM',
      '0/0 PLATE *',
      '0/1 BRACKET',
      '0/1/0 BRACKET_1 *',
      '0/1/1 BRACKET_2 *',
    ]);
  });

  it('builds OBJ and STL trees as their loaders do', () => {
    const obj =
      'v 0 0 0\nv 1 0 0\nv 0 1 0\no Frame\nf 1 2 3\ng empty\ng Rail\nf 1 2 3\nl 1 2\no Points\np 1\no Base Plate\nf 1 2 3\n';
    expect(flat(modelPartTree('obj', Buffer.from(obj), 'x'))).toEqual([
      '0 Frame *',
      '1 Rail',
      '2 Points',
      '3 Base Plate *',
    ]);
    expect(
      flat(modelPartTree('stl', Buffer.from('solid'), 'Pump.stl')),
    ).toEqual(['0 Pump.stl *']);
  });

  it('reads a stored GLB and OBJ from disk', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'model-parts-'));
    try {
      await writeFile(
        join(directory, 'a.glb'),
        glb({ scenes: [{ nodes: [0] }], nodes: [{ name: 'Pump' }] }),
      );
      await writeFile(join(directory, 'a.obj'), 'v 0 0 0\no Tank\nf 1 1 1\n');
      expect(
        flat(await readModelParts(join(directory, 'a.glb'), 'glb', 'x')),
      ).toEqual(['0 Pump']);
      expect(
        flat(await readModelParts(join(directory, 'a.obj'), 'obj', 'x')),
      ).toEqual(['0 Tank *']);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('names part bindings like the designer', () => {
    expect(partBindingProperty('0/2', 'spin')).toBe('part_0_2_spin');
    expect(
      partBindingProperty(Array(30).fill('1').join('/'), 'color'),
    ).toBeUndefined();
    expect(parsePartBindingProperty('part_0_2_color')).toEqual({
      key: '0/2',
      property: 'color',
    });
    expect(parsePartBindingProperty('visible')).toBeUndefined();
  });
});
