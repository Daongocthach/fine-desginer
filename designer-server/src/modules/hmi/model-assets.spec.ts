import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';
import { ConfigService } from '@nestjs/config';
import {
  chmod,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { ModelAssetsService } from './model-assets.service';
import { occtResultToGlb, type OcctResult } from './model-conversion';
import {
  cadFormatOf,
  isValidCadFile,
  isValidMeshFile,
  meshFormatOf,
} from './model-files';
import {
  MODEL_UPLOAD_CHUNK_SIZE,
  ModelUploadsService,
} from './model-uploads.service';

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
      attributes: {
        position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0] },
        normal: { array: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1] },
      },
      index: { array: [0, 1, 2, 1, 3, 2] },
    },
  ],
};

const STEP_HEADER =
  "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n";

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
  nodes: Array<{
    name: string;
    mesh?: number;
    children?: number[];
    rotation?: number[];
  }>;
  meshes: Array<{ primitives: unknown[] }>;
  materials: unknown[];
  buffers: Array<{ byteLength: number }>;
}

function readGlbJson(glb: Uint8Array): GlbJson {
  const buffer = Buffer.from(glb);
  const length = buffer.readUInt32LE(12);
  return JSON.parse(
    buffer.subarray(20, 20 + length).toString('utf8'),
  ) as GlbJson;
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
    expect(
      isValidMeshFile(
        'obj',
        Buffer.from('# cube\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'),
      ),
    ).toBe(true);
    expect(isValidMeshFile('obj', Buffer.from([0, 1, 2, 3]))).toBe(false);
    expect(
      isValidMeshFile(
        'stl',
        Buffer.from('solid a\nfacet normal 0 0 1\nendsolid a\n'),
      ),
    ).toBe(true);
    const binaryStl = Buffer.alloc(84 + 50);
    binaryStl.writeUInt32LE(1, 80);
    expect(isValidMeshFile('stl', binaryStl)).toBe(true);
    expect(isValidMeshFile('glb', Buffer.from('glTF but not really'))).toBe(
      false,
    );
  });
});

describe('ModelAssetsService', () => {
  let uploadDir: string;
  let service: ModelAssetsService;
  const create = jest.fn((args: { data: Record<string, unknown> }) =>
    Promise.resolve({ ...args.data, createdAt: new Date() }),
  );
  /** Assets created so far, found by url or id like Prisma would. */
  const findFirst = jest.fn(
    async (args: {
      where: { projectId: string; OR: Record<string, string>[] };
    }) => {
      const rows = (await Promise.all(
        create.mock.results.map((result) => result.value),
      )) as Record<string, unknown>[];
      return rows.find(
        (row) =>
          row.projectId === args.where.projectId &&
          args.where.OR.some((match) =>
            Object.entries(match).every(([key, value]) => row[key] === value),
          ),
      );
    },
  );

  beforeEach(async () => {
    create.mockClear();
    uploadDir = await mkdtemp(join(tmpdir(), 'model-assets-'));
    // The service resolves UPLOAD_DIR against the server root.
    const relativeDir = relative(resolve(__dirname, '../../..'), uploadDir);
    service = createService(relativeDir, '');
  });

  /** CAD_CONVERTER_PYTHON '' turns the native fallback off. */
  const createService = (
    relativeDir: string,
    converterPython: string,
    nativeFirstMb?: string,
  ) => {
    const settings: Record<string, string> = {
      UPLOAD_DIR: relativeDir,
      CAD_CONVERTER_PYTHON: converterPython,
      ...(nativeFirstMb === undefined
        ? {}
        : { CAD_NATIVE_FIRST_MB: nativeFirstMb }),
    };
    const config = {
      get: (key: string, fallback?: string) => settings[key] ?? fallback,
    } as unknown as ConfigService;
    return new ModelAssetsService(
      { projectAsset: { create, findFirst } } as unknown as PrismaService,
      config,
    );
  };

  afterEach(() => rm(uploadDir, { recursive: true, force: true }));

  const file = (originalname: string, buffer: Buffer) =>
    ({ originalname, buffer }) as Express.Multer.File;
  const projectId = '11111111-1111-4111-8111-111111111111';

  it('stores a GLB as it is', async () => {
    const glb = Buffer.from(occtResultToGlb(ASSEMBLY, 'as1'));
    const asset = await service.upload(
      projectId,
      file('line.glb', glb),
      'medium',
      'user-1',
    );
    expect(asset).toMatchObject({
      kind: 'MODEL3D',
      mimeType: 'model/gltf-binary',
      name: 'line.glb',
      converted: false,
      size: glb.length,
    });
    expect(asset.url).toMatch(
      new RegExp(`^/uploads/projects/${projectId}/assets/[0-9a-f-]+\\.glb$`),
    );
    const stored = await readFile(
      join(uploadDir, asset.url.slice('/uploads/'.length)),
    );
    expect(stored.equals(glb)).toBe(true);
  });

  it('saves the part tree of a stored model and reads it back', async () => {
    const asset = await service.upload(
      projectId,
      file('line.glb', Buffer.from(occtResultToGlb(ASSEMBLY, 'as1'))),
      'medium',
      'user-1',
    );
    const sidecar = join(
      uploadDir,
      asset.url.slice('/uploads/'.length).replace(/\.glb$/, '.parts.json'),
    );
    const saved = JSON.parse(await readFile(sidecar, 'utf8')) as {
      key: string;
      name: string;
    }[];
    expect(saved[0]).toMatchObject({ key: '0', name: 'ASM' });

    // Models stored before the tree was saved (or imported) get it on first use.
    await rm(sidecar);
    for (const ref of [asset.url, `asset:${asset.id}`]) {
      const result = await service.parts(projectId, ref);
      expect(
        result?.parts.map((part) => part.children.map((child) => child.name)),
      ).toEqual([['PLATE', 'BRACKET']]);
    }
    await expect(readFile(sidecar, 'utf8')).resolves.toContain('BRACKET');
    await expect(
      service.parts('22222222-2222-4222-8222-222222222222', asset.url),
    ).resolves.toBeUndefined();
  });

  it('rejects unsupported and mislabelled files', async () => {
    await expect(
      service.upload(projectId, file('a.fbx', Buffer.from('x')), 'medium', 'u'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.upload(
        projectId,
        file('a.glb', Buffer.from('not a glb file')),
        'medium',
        'u',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.upload(
        projectId,
        file('a.stp', Buffer.from('PK\u0003\u0004')),
        'medium',
        'u',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('reports a STEP file without geometry as a conversion error', async () => {
    await expect(
      service.upload(
        projectId,
        file('empty.step', Buffer.from(STEP_HEADER)),
        'low',
        'u',
      ),
    ).rejects.toMatchObject({
      response: { code: 'MODEL_CONVERSION_FAILED' },
    });
    expect(create).not.toHaveBeenCalled();
  });

  describe('native CAD fallback', () => {
    const relativeDir = () =>
      relative(resolve(__dirname, '../../..'), uploadDir);
    /** Stand-in for the Python interpreter: called as <python> <script> <format> <input> <output> <linear> <angular>. */
    const fakePython = async (body: string) => {
      const path = join(uploadDir, 'python');
      await writeFile(path, `#!/bin/sh\n${body}\n`);
      await chmod(path, 0o755);
      return path;
    };

    it('converts a file the WebAssembly converter cannot read', async () => {
      const glb = Buffer.from(occtResultToGlb(ASSEMBLY, 'as1'));
      await writeFile(join(uploadDir, 'fallback.glb'), glb);
      const python = await fakePython(
        `[ "$2" = step ] && [ "$5" = 0.5 ] && cp "${join(uploadDir, 'fallback.glb')}" "$4"`,
      );
      const asset = await createService(relativeDir(), python).upload(
        projectId,
        file('big.stp', Buffer.from(STEP_HEADER)),
        'medium',
        'u',
      );
      expect(asset).toMatchObject({
        converted: true,
        mimeType: 'model/gltf-binary',
        size: glb.length,
      });
    });

    describe('large files', () => {
      const wasm = () =>
        jest.spyOn(
          ModelAssetsService.prototype as unknown as {
            runWasmConversion: () => Promise<Uint8Array>;
          },
          'runWasmConversion',
        );
      afterEach(() => jest.restoreAllMocks());

      it('go to the native converter without the WebAssembly try', async () => {
        const spy = wasm();
        const glb = Buffer.from(occtResultToGlb(ASSEMBLY, 'as1'));
        await writeFile(join(uploadDir, 'native.glb'), glb);
        const python = await fakePython(
          `cp "${join(uploadDir, 'native.glb')}" "$4"`,
        );
        const asset = await createService(relativeDir(), python, '0').upload(
          projectId,
          file('big.stp', Buffer.from(STEP_HEADER)),
          'medium',
          'u',
        );
        expect(asset).toMatchObject({ converted: true, size: glb.length });
        expect(spy).not.toHaveBeenCalled();
      });

      it('fall back to WebAssembly when the native converter is missing', async () => {
        const spy = wasm();
        await expect(
          createService(
            relativeDir(),
            join(uploadDir, 'missing-python'),
            '0',
          ).upload(
            projectId,
            file('big.stp', Buffer.from(STEP_HEADER)),
            'low',
            'u',
          ),
        ).rejects.toMatchObject({
          response: {
            message:
              'The CAD file could not be converted: The CAD file contains no readable geometry',
          },
        });
        expect(spy).toHaveBeenCalledTimes(1);
      });

      it('do not retry WebAssembly after a native failure', async () => {
        const spy = wasm();
        const python = await fakePython(
          'echo "RuntimeError: bad shell" >&2; exit 1',
        );
        await expect(
          createService(relativeDir(), python, '0').upload(
            projectId,
            file('big.stp', Buffer.from(STEP_HEADER)),
            'low',
            'u',
          ),
        ).rejects.toMatchObject({
          response: {
            message:
              'The CAD file could not be converted: RuntimeError: bad shell',
          },
        });
        expect(spy).not.toHaveBeenCalled();
      });
    });

    it('keeps the original error when the fallback is not installed', async () => {
      const python = await fakePython(
        'echo "cascadio is not installed" >&2; exit 2',
      );
      for (const converter of [python, join(uploadDir, 'missing-python')]) {
        await expect(
          createService(relativeDir(), converter).upload(
            projectId,
            file('a.step', Buffer.from(STEP_HEADER)),
            'low',
            'u',
          ),
        ).rejects.toMatchObject({
          response: {
            message:
              'The CAD file could not be converted: The CAD file contains no readable geometry',
          },
        });
      }
    });

    it('reports the native error when that conversion fails too', async () => {
      const python = await fakePython(
        'echo "Traceback..." >&2; echo "RuntimeError: bad shell" >&2; exit 1',
      );
      await expect(
        createService(relativeDir(), python).upload(
          projectId,
          file('a.step', Buffer.from(STEP_HEADER)),
          'low',
          'u',
        ),
      ).rejects.toMatchObject({
        response: {
          message:
            'The CAD file could not be converted: RuntimeError: bad shell',
          code: 'MODEL_CONVERSION_FAILED',
        },
      });
      // Output that is not a GLB is rejected.
      const garbage = await fakePython('echo nope > "$4"');
      await expect(
        createService(relativeDir(), garbage).upload(
          projectId,
          file('a.step', Buffer.from(STEP_HEADER)),
          'low',
          'u',
        ),
      ).rejects.toMatchObject({
        response: { code: 'MODEL_CONVERSION_FAILED' },
      });
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('chunked upload', () => {
    let uploads: ModelUploadsService;
    const emit = jest.fn();

    beforeEach(() => {
      emit.mockClear();
      const relativeDir = relative(resolve(__dirname, '../../..'), uploadDir);
      const config = {
        get: (key: string, fallback?: string) =>
          key === 'UPLOAD_DIR' ? relativeDir : fallback,
      } as unknown as ConfigService;
      uploads = new ModelUploadsService(
        service,
        { emit } as unknown as ProjectChangeEvents,
        config,
      );
    });

    /** Polls the upload like the web client until it is stored or fails. */
    const finish = async (uploadId: string, userId: string) => {
      let state = uploads.complete(projectId, uploadId, 'medium', userId);
      while (state.status === 'processing') {
        await new Promise((resolveWait) => setTimeout(resolveWait, 5));
        state = uploads.status(projectId, uploadId, userId);
      }
      return state.asset;
    };

    /** Binary STL a little larger than one chunk. */
    const bigStl = () => {
      const triangles = Math.ceil(MODEL_UPLOAD_CHUNK_SIZE / 50) + 10;
      const stl = Buffer.alloc(84 + triangles * 50);
      stl.writeUInt32LE(triangles, 80);
      return stl;
    };

    // Converting the 32 MiB STL takes about a second on an idle machine and far
    // longer on a busy one, so this test gets more than Jest's default 5 s.
    it('joins the chunks and stores the model', async () => {
      const stl = bigStl();
      const { uploadId, chunkSize, chunkCount } = await uploads.start(
        projectId,
        'big.stl',
        stl.length,
        'user-1',
      );
      expect(chunkCount).toBe(2);
      // Chunks may arrive in any order.
      await uploads.putChunk(
        projectId,
        uploadId,
        1,
        stl.subarray(chunkSize),
        'user-1',
      );
      await uploads.putChunk(
        projectId,
        uploadId,
        0,
        stl.subarray(0, chunkSize),
        'user-1',
      );
      const asset = await finish(uploadId, 'user-1');
      // Stored as GLB: every corner of the blank STL welds to one vertex.
      expect(asset).toMatchObject({
        kind: 'MODEL3D',
        mimeType: 'model/gltf-binary',
        name: 'big.stl',
        converted: true,
      });
      const stored = await readFile(
        join(uploadDir, asset.url.slice('/uploads/'.length)),
      );
      expect(isValidMeshFile('glb', stored)).toBe(true);
      expect(stored.length).toBeLessThan(stl.length / 5);
      expect(emit).toHaveBeenCalledWith({ projectId, scope: 'library' });
      // Completing again reports the same asset; the chunks are gone and no more are taken.
      expect(uploads.complete(projectId, uploadId, 'medium', 'user-1')).toEqual(
        { status: 'done', asset },
      );
      expect(create).toHaveBeenCalledTimes(1);
      await expect(
        uploads.putChunk(
          projectId,
          uploadId,
          0,
          stl.subarray(0, chunkSize),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(
        readdir(join(uploadDir, 'tmp', 'model-uploads')),
      ).resolves.toEqual([]);
    }, 30_000);

    it('rejects bad files, chunks and sessions', async () => {
      await expect(
        uploads.start(projectId, 'a.fbx', 10, 'u'),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        uploads.start(projectId, 'a.glb', 2 * 1024 * 1024 * 1024, 'u'),
      ).rejects.toBeInstanceOf(BadRequestException);
      const { uploadId } = await uploads.start(projectId, 'a.glb', 100, 'u');
      await expect(
        uploads.putChunk(projectId, uploadId, 1, Buffer.alloc(100), 'u'),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        uploads.putChunk(projectId, uploadId, 0, Buffer.alloc(99), 'u'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(() =>
        uploads.complete(projectId, uploadId, 'medium', 'u'),
      ).toThrow(BadRequestException);
      expect(() => uploads.status(projectId, uploadId, 'u')).toThrow(
        ConflictException,
      );
      // Another user or project cannot use the session.
      await expect(
        uploads.putChunk(projectId, uploadId, 0, Buffer.alloc(100), 'other'),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        uploads.putChunk(
          '22222222-2222-4222-8222-222222222222',
          uploadId,
          0,
          Buffer.alloc(100),
          'u',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      // The joined file is still checked: 100 zero bytes are not a GLB.
      await uploads.putChunk(projectId, uploadId, 0, Buffer.alloc(100), 'u');
      await expect(finish(uploadId, 'u')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(() => uploads.status(projectId, uploadId, 'u')).toThrow(
        BadRequestException,
      );
      expect(emit).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });
  });
});
