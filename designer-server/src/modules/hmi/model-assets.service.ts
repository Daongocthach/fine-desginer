import { BadRequestException, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { PrismaService } from '../../database/prisma.service';
import { convertCadToGlb, type CadFormat, type CadQuality } from './model-conversion';
import { cadFormatOf, isValidCadFile, isValidMeshFile, meshFormatOf, MESH_FORMATS } from './model-files';

/** One CAD conversion at a time: it is CPU heavy and must not starve tag polling. */
const CONVERSION_TIMEOUT_MS = 5 * 60_000;
const WORKER_FILE = join(__dirname, 'model-conversion.worker.js');

/**
 * 3D model assets (`kind: MODEL3D`) of a project. GLB, STL and OBJ files are
 * checked and stored as they are; STEP, IGES and BREP files are triangulated
 * to GLB in a worker thread. The original CAD file is not kept.
 */
@Injectable()
export class ModelAssetsService {
  private readonly logger = new Logger(ModelAssetsService.name);
  private readonly uploadRoot: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.uploadRoot = resolve(__dirname, '../../..', config.get<string>('UPLOAD_DIR', 'uploads'));
  }

  upload(projectId: string, file: Express.Multer.File | undefined, quality: CadQuality, userId: string) {
    return this.store(projectId, file?.originalname ?? 'model', file?.buffer, quality, userId);
  }

  /** Checks, converts when needed and stores a model file (whole upload or joined chunks). */
  async store(projectId: string, originalName: string, input: Uint8Array | undefined, quality: CadQuality, userId: string) {
    if (!input?.length) throw new BadRequestException('Model file is required');
    const cad = cadFormatOf(originalName);
    const mesh = meshFormatOf(originalName);
    if (!cad && !mesh) throw new BadRequestException('Supported 3D formats: GLB, STL, OBJ, STEP/STP, IGES/IGS, BREP');

    let output: Uint8Array = input;
    let format = mesh ? MESH_FORMATS[mesh] : MESH_FORMATS.glb;
    if (mesh) {
      if (!isValidMeshFile(mesh, input)) throw new BadRequestException(`The file is not a valid ${mesh.toUpperCase()} model`);
    } else if (cad) {
      if (!isValidCadFile(cad, input)) throw new BadRequestException(`The file is not a valid ${cad.toUpperCase()} file`);
      const started = Date.now();
      output = await this.convert(input, cad, quality, baseName(originalName));
      format = MESH_FORMATS.glb;
      this.logger.log(`Converted ${cad.toUpperCase()} (${input.byteLength} B) to GLB (${output.byteLength} B) in ${Date.now() - started} ms`);
    }

    const id = randomUUID();
    const directory = join(this.uploadRoot, 'projects', projectId, 'assets');
    const fileName = `${id}${format.extension}`;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, fileName), output, { flag: 'wx' });
    const url = `/uploads/projects/${projectId}/assets/${fileName}`;
    const name = originalName.replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 200) || 'model';
    try {
      const asset = await this.prisma.projectAsset.create({
        data: { id, projectId, name, kind: 'MODEL3D', url, mimeType: format.mimeType, size: output.byteLength, createdById: userId },
      });
      return { ...asset, ref: `asset:${asset.id}`, converted: Boolean(cad) };
    } catch (error) {
      await unlink(join(directory, fileName)).catch(() => undefined);
      throw error;
    }
  }

  /** Queued so only one conversion runs at a time. */
  private convert(content: Uint8Array, format: CadFormat, quality: CadQuality, name: string): Promise<Uint8Array> {
    const run = this.queue.then(() => this.runConversion(content, format, quality, name));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async runConversion(content: Uint8Array, format: CadFormat, quality: CadQuality, name: string): Promise<Uint8Array> {
    // Compiled builds run the worker; ts-jest (no .js worker file) converts inline.
    if (!existsSync(WORKER_FILE)) {
      try {
        return await convertCadToGlb(content, format, quality, name);
      } catch (error) {
        throw conversionError(error instanceof Error ? error.message : String(error));
      }
    }
    return new Promise<Uint8Array>((resolvePromise, reject) => {
      const worker = new Worker(WORKER_FILE, { workerData: { content, format, quality, name }, resourceLimits: { maxOldGenerationSizeMb: 2048 } });
      const timer = setTimeout(() => {
        void worker.terminate();
        reject(conversionError('The conversion took too long; try a lower quality or a smaller file'));
      }, CONVERSION_TIMEOUT_MS);
      const finish = () => {
        clearTimeout(timer);
        void worker.terminate();
      };
      worker.once('message', (message: { ok: true; glb: Uint8Array } | { ok: false; message: string }) => {
        finish();
        if (message.ok) resolvePromise(message.glb);
        else reject(conversionError(message.message));
      });
      worker.once('error', (error) => {
        finish();
        reject(conversionError(error.message));
      });
      worker.once('exit', (code) => {
        clearTimeout(timer);
        if (code !== 0) reject(conversionError('The converter stopped unexpectedly (the model may be too large)'));
      });
    });
  }
}

function baseName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, '').slice(0, 120) || 'model';
}

function conversionError(detail: string) {
  return new UnprocessableEntityException({ message: `The CAD file could not be converted: ${detail}`, code: 'MODEL_CONVERSION_FAILED' });
}
