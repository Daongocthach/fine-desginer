import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { ModelAssetsService } from './model-assets.service';
import { occtResultToGlb, type OcctResult } from './model-conversion';
import { cadFormatOf, isValidCadFile, isValidMeshFile, meshFormatOf } from './model-files';

/** Two-part assembly: a red triangle and a blue one with one green face. */
const ASSEMBLY: OcctResult = {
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
      color: [1, 0, 0],
      attributes: { position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0] } },
      index: { array: [0, 1, 2] },
    },
    {
      name: 'BRACKET',
      color: [0, 0, 1],
      brep_faces: [
        { first: 0, last: 0, color: null },
        { first: 1, last: 1, color: [0, 1, 0] },
      ],
      attributes: { position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0] }, normal: { array: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1] } },
      index: { array: [0, 1, 2, 1, 3, 2] },
    },
  ],
};

const STEP_HEADER = 'ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((\'\'),\'2;1\');\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n';

describe('occtResultToGlb', () => {
  it('keeps the assembly tree, part names and face colours', () => {
    const glb = occtResultToGlb(ASSEMBLY, 'as1');
    expect(isValidMeshFile('glb', glb)).toBe(true);
    const json = readGlbJson(glb);
    // The unnamed STEP root is dropped: the assembly is the root part.
    const assembly = json.nodes[json.scenes[0].nodes[0]];
    expect(assembly.name).toBe('ASM');
    // CAD axes are kept; the widget turns Z-up models upright.
    expect(assembly.rotation).toBeUndefined();
    const parts = assembly.children!.map((index) => json.nodes[index]);
    expect(parts.map((node) => node.name)).toEqual(['PLATE', 'BRACKET']);
    // One primitive per face colour.
    expect(json.meshes[parts[1].mesh!].primitives).toHaveLength(2);
    expect(json.materials).toHaveLength(3);
    expect(json.buffers[0].byteLength).toBeGreaterThan(0);
  });
});

interface GlbJson {
  scenes: Array<{ nodes: number[] }>;
  nodes: Array<{ name: string; mesh?: number; children?: number[]; rotation?: number[] }>;
  meshes: Array<{ primitives: unknown[] }>;
  materials: unknown[];
  buffers: Array<{ byteLength: number }>;
}

function readGlbJson(glb: Uint8Array): GlbJson {
  const buffer = Buffer.from(glb);
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString('utf8')) as GlbJson;
}

describe('model file checks', () => {
  it('maps extensions to formats', () => {
    expect(cadFormatOf('Pump.STP')).toBe('step');
    expect(cadFormatOf('a.iges')).toBe('iges');
    expect(meshFormatOf('/uploads/x/a.glb')).toBe('glb');
    expect(meshFormatOf('a.fbx')).toBeUndefined();
  });

  it('accepts real headers and rejects renamed files', () => {
    expect(isValidCadFile('step', Buffer.from(STEP_HEADER))).toBe(true);
    expect(isValidCadFile('step', Buffer.from('<html></html>'))).toBe(false);
    expect(isValidMeshFile('obj', Buffer.from('# cube\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'))).toBe(true);
    expect(isValidMeshFile('obj', Buffer.from([0, 1, 2, 3]))).toBe(false);
    expect(isValidMeshFile('stl', Buffer.from('solid a\nfacet normal 0 0 1\nendsolid a\n'))).toBe(true);
    const binaryStl = Buffer.alloc(84 + 50);
    binaryStl.writeUInt32LE(1, 80);
    expect(isValidMeshFile('stl', binaryStl)).toBe(true);
    expect(isValidMeshFile('glb', Buffer.from('glTF but not really'))).toBe(false);
  });
});

describe('ModelAssetsService', () => {
  let uploadDir: string;
  let service: ModelAssetsService;
  const create = jest.fn((args: { data: Record<string, unknown> }) => Promise.resolve({ ...args.data, createdAt: new Date() }));

  beforeEach(async () => {
    create.mockClear();
    uploadDir = await mkdtemp(join(tmpdir(), 'model-assets-'));
    // The service resolves UPLOAD_DIR against the server root.
    const relativeDir = relative(resolve(__dirname, '../../..'), uploadDir);
    const config = { get: (key: string, fallback?: string) => (key === 'UPLOAD_DIR' ? relativeDir : fallback) } as unknown as ConfigService;
    service = new ModelAssetsService({ projectAsset: { create } } as unknown as PrismaService, config);
  });

  afterEach(() => rm(uploadDir, { recursive: true, force: true }));

  const file = (originalname: string, buffer: Buffer) => ({ originalname, buffer }) as Express.Multer.File;
  const projectId = '11111111-1111-4111-8111-111111111111';

  it('stores a GLB as it is', async () => {
    const glb = Buffer.from(occtResultToGlb(ASSEMBLY, 'as1'));
    const asset = await service.upload(projectId, file('line.glb', glb), 'medium', 'user-1');
    expect(asset).toMatchObject({ kind: 'MODEL3D', mimeType: 'model/gltf-binary', name: 'line.glb', converted: false, size: glb.length });
    expect(asset.url).toMatch(new RegExp(`^/uploads/projects/${projectId}/assets/[0-9a-f-]+\\.glb$`));
    const stored = await readFile(join(uploadDir, asset.url.slice('/uploads/'.length)));
    expect(stored.equals(glb)).toBe(true);
  });

  it('rejects unsupported and mislabelled files', async () => {
    await expect(service.upload(projectId, file('a.fbx', Buffer.from('x')), 'medium', 'u')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.upload(projectId, file('a.glb', Buffer.from('not a glb file')), 'medium', 'u')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.upload(projectId, file('a.stp', Buffer.from('PK\u0003\u0004')), 'medium', 'u')).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('reports a STEP file without geometry as a conversion error', async () => {
    await expect(service.upload(projectId, file('empty.step', Buffer.from(STEP_HEADER)), 'low', 'u')).rejects.toMatchObject({
      response: { code: 'MODEL_CONVERSION_FAILED' },
    });
    expect(create).not.toHaveBeenCalled();
  });
});
