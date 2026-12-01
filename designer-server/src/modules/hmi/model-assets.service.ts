import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { PrismaService } from '../../database/prisma.service';
import type { CadFormat, CadQuality } from './model-conversion';
import {
  runConversionJob,
  type ConversionJob,
} from './model-conversion.worker';
import type { ConvertibleMeshFormat } from './model-mesh-conversion';
import {
  convertCadNatively,
  NativeConverterUnavailableError,
} from './model-native-conversion';
import {
  cadFormatOf,
  isValidCadFile,
  isValidMeshFile,
  meshFormatOf,
  MESH_FORMATS,
  type MeshFormat,
} from './model-files';
import { GlbGeometry, type ModelBounds } from './model-geometry';
import { detectJoints, type JointDetection } from './model-joints';
import { modelPartTree, readModelParts, type ModelPart } from './model-parts';

/** One CAD conversion at a time: it is CPU heavy and must not starve tag polling. */
const CONVERSION_TIMEOUT_MS = 5 * 60_000;
/** The native fallback handles the large files, which take longer. */
const NATIVE_CONVERSION_TIMEOUT_MS = 15 * 60_000;
const WORKER_FILE = join(__dirname, 'model-conversion.worker.js');
/** Joint detection reads every triangle of the parts; larger selections would stall the server. */
const MAX_JOINT_PARTS = 40;
const MAX_JOINT_TRIANGLES = 2_000_000;

/**
 * 3D model assets (`kind: MODEL3D`) of a project. Everything is stored as
 * GLB, the viewer's native format: GLB files as they are, STL and OBJ files
 * re-encoded (welded, binary; several times smaller) and STEP, IGES and BREP
 * files triangulated, both in a worker thread. The original file is not kept.
 *
 * The worker's converter (occt-import-js, WebAssembly) is capped at 2 GB of
 * memory, so large STEP/IGES assemblies come back without geometry. Those are
 * converted again by native OpenCASCADE (scripts/cad-to-glb.py, Python +
 * cascadio) when CAD_CONVERTER_PYTHON points to an interpreter that has it.
 * Files from CAD_NATIVE_FIRST_MB on go to the native converter first.
 */
@Injectable()
export class ModelAssetsService {
  private readonly logger = new Logger(ModelAssetsService.name);
  private readonly uploadRoot: string;
  /** Interpreter of the native fallback; empty disables it. */
  private readonly converterPython: string;
  /** STEP/IGES files from this size (bytes) go to the native converter first. */
  private readonly nativeFirstSize: number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.uploadRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
    );
    this.converterPython = config
      .get<string>('CAD_CONVERTER_PYTHON', 'python3')
      .trim();
    const nativeFirstMb = Number(
      config.get<string>('CAD_NATIVE_FIRST_MB', '64'),
    );
    this.nativeFirstSize =
      Number.isFinite(nativeFirstMb) && nativeFirstMb >= 0
        ? nativeFirstMb * 1024 * 1024
        : 64 * 1024 * 1024;
  }

  upload(
    projectId: string,
    file: Express.Multer.File | undefined,
    quality: CadQuality,
    userId: string,
  ) {
    return this.store(
      projectId,
      file?.originalname ?? 'model',
      file?.buffer,
      quality,
      userId,
    );
  }

  /** Checks, converts when needed and stores a model file (whole upload or joined chunks). */
  async store(
    projectId: string,
    originalName: string,
    input: Uint8Array | undefined,
    quality: CadQuality,
    userId: string | undefined,
  ) {
    if (!input?.length) throw new BadRequestException('Model file is required');
    const cad = cadFormatOf(originalName);
    const mesh = meshFormatOf(originalName);
    if (!cad && !mesh)
      throw new BadRequestException(
        'Supported 3D formats: GLB, STL, OBJ, STEP/STP, IGES/IGS, BREP',
      );

    let output: Uint8Array = input;
    let meshFormat: MeshFormat = mesh ?? 'glb';
    let format = MESH_FORMATS[meshFormat];
    let converted = Boolean(cad);
    if (mesh) {
      if (!isValidMeshFile(mesh, input))
        throw new BadRequestException(
          `The file is not a valid ${mesh.toUpperCase()} model`,
        );
      if (mesh !== 'glb') {
        const glb = await this.convertMesh(input, mesh, baseName(originalName));
        if (glb) {
          output = glb;
          meshFormat = 'glb';
          format = MESH_FORMATS.glb;
          converted = true;
        }
      }
    } else if (cad) {
      if (!isValidCadFile(cad, input))
        throw new BadRequestException(
          `The file is not a valid ${cad.toUpperCase()} file`,
        );
      const started = Date.now();
      output = await this.convert(input, cad, quality, baseName(originalName));
      format = MESH_FORMATS.glb;
      this.logger.log(
        `Converted ${cad.toUpperCase()} (${input.byteLength} B) to GLB (${output.byteLength} B) in ${Date.now() - started} ms`,
      );
    }

    const id = randomUUID();
    const directory = join(this.uploadRoot, 'projects', projectId, 'assets');
    const fileName = `${id}${format.extension}`;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, fileName), output, { flag: 'wx' });
    const url = `/uploads/projects/${projectId}/assets/${fileName}`;
    const name =
      originalName.replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 200) || 'model';
    try {
      const asset = await this.prisma.projectAsset.create({
        data: {
          id,
          projectId,
          name,
          kind: 'MODEL3D',
          url,
          mimeType: format.mimeType,
          size: output.byteLength,
          createdById: userId,
        },
      });
      await this.storeParts(join(directory, fileName), () =>
        modelPartTree(meshFormat, output, name),
      );
      return { ...asset, ref: `asset:${asset.id}`, converted };
    } catch (error) {
      await unlink(join(directory, fileName)).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Part tree of a project model, by its `/uploads/...` URL or asset id. It is
   * saved next to the file on upload (`<id>.parts.json`); models stored before
   * that, or imported with a project package, get it on first use.
   */
  async parts(
    projectId: string,
    ref: string,
  ): Promise<
    { id: string; name: string; url: string; parts: ModelPart[] } | undefined
  > {
    const stored = await this.modelFile(projectId, ref);
    if (!stored) return undefined;
    const { asset, file, format } = stored;
    const saved = await readFile(partsFile(file), 'utf8').then(
      (text) => JSON.parse(text) as ModelPart[],
      () => undefined,
    );
    const parts =
      saved ??
      (await this.storeParts(file, () =>
        readModelParts(file, format, asset.name),
      ));
    return parts && { ...asset, parts };
  }

  /**
   * Joints of a set of parts of a GLB model (see `detectJoints`): one part key
   * means its children (a robot assembly), several keys are the parts
   * themselves. `base` is the part the others hang from; by default the
   * largest end of the chain.
   */
  async joints(
    projectId: string,
    ref: string,
    keys: string[],
    base?: string,
  ): Promise<JointDetection> {
    const stored = await this.modelFile(projectId, ref);
    if (!stored)
      throw new BadRequestException({
        message: 'Model not found',
        code: 'MODEL_NOT_FOUND',
      });
    if (stored.format !== 'glb')
      throw new BadRequestException({
        message: 'Joints are detected on GLB models only',
        code: 'MODEL_JOINTS_UNSUPPORTED',
      });
    const tree = (await this.parts(projectId, ref))?.parts ?? [];
    const find = (
      key: string,
      list: ModelPart[] = tree,
    ): ModelPart | undefined => {
      for (const part of list) {
        if (part.key === key) return part;
        if (key.startsWith(`${part.key}/`)) return find(key, part.children);
      }
      return undefined;
    };
    const unknown = keys.filter((key) => !find(key));
    if (unknown.length)
      throw new BadRequestException({
        message: `Unknown parts: ${unknown.join(', ')}`,
        code: 'MODEL_PART_NOT_FOUND',
      });
    const selected =
      keys.length === 1
        ? find(keys[0])!.children.map((part) => part.key)
        : [...new Set(keys)];
    if (selected.length < 2)
      throw new BadRequestException({
        message: 'Pick at least two parts',
        code: 'MODEL_JOINTS_TOO_FEW',
      });
    if (selected.length > MAX_JOINT_PARTS)
      throw new BadRequestException({
        message: `At most ${MAX_JOINT_PARTS} parts at a time`,
        code: 'MODEL_JOINTS_TOO_MANY',
      });
    let geometry: GlbGeometry;
    try {
      geometry = await GlbGeometry.read(stored.file);
    } catch (error) {
      throw new UnprocessableEntityException({
        message: `The model geometry could not be read: ${error instanceof Error ? error.message : String(error)}`,
        code: 'MODEL_GEOMETRY_UNREADABLE',
      });
    }
    const parts = selected.map((key) => ({
      key,
      triangles: geometry.triangles(key),
    }));
    const triangles = parts.reduce(
      (sum, part) => sum + part.triangles.indices.length / 3,
      0,
    );
    if (triangles > MAX_JOINT_TRIANGLES)
      throw new BadRequestException({
        message: 'The parts have too many triangles; pick fewer parts',
        code: 'MODEL_JOINTS_TOO_LARGE',
      });
    return detectJoints(
      parts,
      base && selected.includes(base) ? base : undefined,
    );
  }

  /**
   * A project model by its `/uploads/...` URL, asset id or file name, with the
   * box it fills (GLB only; `undefined` when the geometry cannot be read).
   */
  async describe(
    projectId: string,
    ref: string,
  ): Promise<
    | { name: string; url: string; format: MeshFormat; bounds?: ModelBounds }
    | undefined
  > {
    const named = await this.prisma.projectAsset.findFirst({
      where: { projectId, kind: 'MODEL3D', name: ref },
      orderBy: { createdAt: 'desc' },
      select: { url: true },
    });
    const stored = await this.modelFile(projectId, named?.url ?? ref);
    if (!stored) return undefined;
    const { asset, file, format } = stored;
    let bounds: ModelBounds | undefined;
    if (format === 'glb')
      bounds = await GlbGeometry.read(file).then(
        (geometry) => geometry.bounds(),
        () => undefined,
      );
    return { name: asset.name, url: asset.url, format, bounds };
  }

  /** File names of the project's 3D models, newest first. */
  async names(projectId: string): Promise<string[]> {
    const assets = await this.prisma.projectAsset.findMany({
      where: { projectId, kind: 'MODEL3D' },
      orderBy: { createdAt: 'desc' },
      select: { name: true },
      take: 100,
    });
    return assets.map((asset) => asset.name);
  }

  /** Stored file of a project model, by its `/uploads/...` URL or asset id. */
  async modelFile(projectId: string, ref: string) {
    const id = ref.replace(/^asset:/, '');
    const asset = await this.prisma.projectAsset.findFirst({
      where: {
        projectId,
        kind: 'MODEL3D',
        OR: [{ url: ref }, ...(/^[0-9a-f-]{36}$/i.test(id) ? [{ id }] : [])],
      },
      select: { id: true, name: true, url: true },
    });
    const prefix = `/uploads/projects/${projectId}/assets/`;
    if (!asset?.url.startsWith(prefix)) return undefined;
    const fileName = asset.url.slice(prefix.length);
    const format = meshFormatOf(fileName);
    if (!format || fileName.includes('/')) return undefined;
    return {
      asset,
      format,
      file: join(this.uploadRoot, 'projects', projectId, 'assets', fileName),
    };
  }

  /** A broken tree must not fail the upload: the viewer still loads the model. */
  private async storeParts(
    file: string,
    build: () => ModelPart[] | Promise<ModelPart[]>,
  ) {
    try {
      const parts = await build();
      await writeFile(partsFile(file), JSON.stringify(parts));
      return parts;
    } catch (error) {
      this.logger.warn(
        `Part tree of ${file} could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
  }

  /** Queued so only one conversion runs at a time. */
  private convert(
    content: Uint8Array,
    format: CadFormat,
    quality: CadQuality,
    name: string,
  ): Promise<Uint8Array> {
    return this.enqueue(() =>
      this.runConversion(content, format, quality, name),
    );
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * STL/OBJ to GLB. A file the converter cannot read is kept as it was
   * uploaded (the viewer still shows STL/OBJ), so this never fails the upload.
   */
  private async convertMesh(
    content: Uint8Array,
    format: ConvertibleMeshFormat,
    name: string,
  ): Promise<Uint8Array | undefined> {
    const started = Date.now();
    try {
      const glb = await this.enqueue(() =>
        this.runJob(
          { kind: 'mesh', content, format, name },
          (detail) => new Error(detail),
        ),
      );
      if (!isValidMeshFile('glb', glb))
        throw new Error('The converter did not produce a GLB file');
      this.logger.log(
        `Converted ${format.toUpperCase()} (${content.byteLength} B) to GLB (${glb.byteLength} B) in ${Date.now() - started} ms`,
      );
      return glb;
    } catch (error) {
      this.logger.warn(
        `${format.toUpperCase()} kept as uploaded, GLB conversion failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
  }

  private async runConversion(
    content: Uint8Array,
    format: CadFormat,
    quality: CadQuality,
    name: string,
  ): Promise<Uint8Array> {
    const python = this.converterPython;
    if (format === 'brep' || !python)
      return this.runWasmConversion(content, format, quality, name);
    // Large files skip the WebAssembly try: it fails on them anyway, after minutes at its 2 GB cap.
    if (content.byteLength >= this.nativeFirstSize) {
      try {
        return await this.runNativeConversion(python, content, format, quality);
      } catch (error) {
        if (!(error instanceof NativeConverterUnavailableError)) throw error;
        return this.runWasmConversion(content, format, quality, name);
      }
    }
    try {
      return await this.runWasmConversion(content, format, quality, name);
    } catch (error) {
      try {
        return await this.runNativeConversion(python, content, format, quality);
      } catch (nativeError) {
        // The WebAssembly error stays the answer when the fallback is missing; otherwise the native one is more telling.
        throw nativeError instanceof NativeConverterUnavailableError
          ? error
          : nativeError;
      }
    }
  }

  /** Native OpenCASCADE conversion; throws NativeConverterUnavailableError when it is not installed. */
  private async runNativeConversion(
    python: string,
    content: Uint8Array,
    format: Exclude<CadFormat, 'brep'>,
    quality: CadQuality,
  ): Promise<Uint8Array> {
    const started = Date.now();
    try {
      const glb = await convertCadNatively(
        python,
        content,
        format,
        quality,
        NATIVE_CONVERSION_TIMEOUT_MS,
      );
      if (!isValidMeshFile('glb', glb))
        throw new Error('The native converter did not produce a GLB file');
      this.logger.log(
        `Converted ${format.toUpperCase()} with native OpenCASCADE in ${Date.now() - started} ms`,
      );
      return glb;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (error instanceof NativeConverterUnavailableError) {
        this.logger.warn(`Native CAD converter unavailable: ${detail}`);
        throw error;
      }
      this.logger.warn(
        `Native CAD conversion failed after ${Date.now() - started} ms: ${detail}`,
      );
      throw conversionError(detail);
    }
  }

  private runWasmConversion(
    content: Uint8Array,
    format: CadFormat,
    quality: CadQuality,
    name: string,
  ): Promise<Uint8Array> {
    return this.runJob(
      { kind: 'cad', content, format, quality, name },
      conversionError,
    );
  }

  /** Runs a conversion in a worker thread; ts-jest (no .js worker file) converts inline. */
  private async runJob(
    job: ConversionJob,
    failure: (detail: string) => Error,
  ): Promise<Uint8Array> {
    if (!existsSync(WORKER_FILE)) {
      try {
        return await runConversionJob(job);
      } catch (error) {
        throw failure(error instanceof Error ? error.message : String(error));
      }
    }
    return new Promise<Uint8Array>((resolvePromise, reject) => {
      const worker = new Worker(WORKER_FILE, {
        workerData: job,
        resourceLimits: { maxOldGenerationSizeMb: 2048 },
      });
      const timer = setTimeout(() => {
        void worker.terminate();
        reject(
          failure(
            'The conversion took too long; try a lower quality or a smaller file',
          ),
        );
      }, CONVERSION_TIMEOUT_MS);
      const finish = () => {
        clearTimeout(timer);
        void worker.terminate();
      };
      worker.once(
        'message',
        (
          message:
            { ok: true; glb: Uint8Array } | { ok: false; message: string },
        ) => {
          finish();
          if (message.ok) resolvePromise(message.glb);
          else reject(failure(message.message));
        },
      );
      worker.once('error', (error) => {
        finish();
        reject(failure(error.message));
      });
      worker.once('exit', (code) => {
        clearTimeout(timer);
        if (code !== 0)
          reject(
            failure(
              'The converter stopped unexpectedly (the model may be too large)',
            ),
          );
      });
    });
  }
}

function partsFile(modelFile: string) {
  return modelFile.replace(/\.[^.]+$/, '.parts.json');
}

function baseName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, '').slice(0, 120) || 'model';
}

function conversionError(detail: string) {
  return new UnprocessableEntityException({
    message: `The CAD file could not be converted: ${detail}`,
    code: 'MODEL_CONVERSION_FAILED',
  });
}
