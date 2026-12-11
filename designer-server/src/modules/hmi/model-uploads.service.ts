import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, open as openFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';
import type { CadQuality } from './model-conversion';
import { cadFormatOf, meshFormatOf } from './model-files';
import { ModelAssetsService } from './model-assets.service';

/** Chunk size: well under the 100 MB request limit of Cloudflare and other proxies. */
export const MODEL_UPLOAD_CHUNK_SIZE = 32 * 1024 * 1024;
/** Largest model accepted by a chunked upload. */
export const MODEL_UPLOAD_MAX_SIZE = 5 * 1024 * 1024 * 1024;
/** Uploads a user may have open (not yet stored) at once. */
const MODEL_UPLOADS_PER_USER = 3;
/**
 * Bytes of all open uploads together: bounds the disk used by chunks and the
 * memory used while joined files are stored.
 */
const MODEL_UPLOADS_TOTAL_SIZE = 2 * MODEL_UPLOAD_MAX_SIZE;
/** Unfinished uploads are dropped (with their chunks), and results forgotten, after this time. */
const UPLOAD_TTL_MS = 60 * 60_000;

interface UploadSession {
  projectId: string;
  userId: string;
  fileName: string;
  size: number;
  chunkCount: number;
  received: Set<number>;
  directory: string;
  expiresAt: number;
  /** Set once complete() started joining and storing the file. */
  processing?: Promise<void>;
  result?: Awaited<ReturnType<ModelAssetsService['store']>>;
  error?: HttpException;
}

export type ModelUploadStatus =
  | { status: 'processing' }
  | { status: 'done'; asset: Awaited<ReturnType<ModelAssetsService['store']>> };

/**
 * Chunked upload of large 3D models: start a session, PUT each chunk, then
 * complete it. The joined file goes through the same checks and CAD
 * conversion as a single-request upload. That can take minutes, longer than
 * proxies keep a request open (Cloudflare: 100 s), so complete() only starts
 * it and the client polls status(). Chunks are kept on disk under
 * UPLOAD_DIR/tmp until the file is stored or the upload expires.
 */
@Injectable()
export class ModelUploadsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ModelUploadsService.name);
  private readonly tempRoot: string;
  private readonly sessions = new Map<string, UploadSession>();

  constructor(
    private readonly modelAssets: ModelAssetsService,
    private readonly projectChanges: ProjectChangeEvents,
    config: ConfigService,
  ) {
    this.tempRoot = resolve(
      __dirname,
      '../../..',
      config.get<string>('UPLOAD_DIR', 'uploads'),
      'tmp',
      'model-uploads',
    );
  }

  /** Sessions live in memory: chunks left by a previous run can never complete. */
  async onModuleInit() {
    await rm(this.tempRoot, { recursive: true, force: true });
  }

  async onModuleDestroy() {
    await Promise.all([...this.sessions.keys()].map((id) => this.drop(id)));
  }

  async start(
    projectId: string,
    fileName: string,
    size: number,
    userId: string,
  ) {
    await this.dropExpired();
    if (!cadFormatOf(fileName) && !meshFormatOf(fileName)) {
      throw new BadRequestException(
        'Supported 3D formats: GLB, STL, OBJ, STEP/STP, IGES/IGS, BREP',
      );
    }
    if (size > MODEL_UPLOAD_MAX_SIZE)
      throw new BadRequestException(
        `The model must not exceed ${MODEL_UPLOAD_MAX_SIZE / 1024 ** 3} GB`,
      );
    const open = [...this.sessions.values()].filter(
      (session) => !session.result && !session.error,
    );
    if (
      open.filter((session) => session.userId === userId).length >=
      MODEL_UPLOADS_PER_USER
    ) {
      throw new ConflictException(
        `At most ${MODEL_UPLOADS_PER_USER} model uploads at a time; wait for the others to finish`,
      );
    }
    if (
      open.reduce((total, session) => total + session.size, 0) + size >
      MODEL_UPLOADS_TOTAL_SIZE
    ) {
      throw new ConflictException(
        'Too many model uploads are in progress; try again later',
      );
    }
    const uploadId = randomUUID();
    const directory = join(this.tempRoot, uploadId);
    await mkdir(directory, { recursive: true });
    const chunkCount = Math.ceil(size / MODEL_UPLOAD_CHUNK_SIZE);
    this.sessions.set(uploadId, {
      projectId,
      userId,
      fileName,
      size,
      chunkCount,
      received: new Set(),
      directory,
      expiresAt: Date.now() + UPLOAD_TTL_MS,
    });
    return { uploadId, chunkSize: MODEL_UPLOAD_CHUNK_SIZE, chunkCount };
  }

  async putChunk(
    projectId: string,
    uploadId: string,
    index: number,
    chunk: Uint8Array | undefined,
    userId: string,
  ) {
    const session = this.session(projectId, uploadId, userId);
    if (session.processing)
      throw new ConflictException('The upload is already complete');
    if (!Number.isInteger(index) || index < 0 || index >= session.chunkCount)
      throw new BadRequestException('Invalid chunk index');
    const expected =
      index === session.chunkCount - 1
        ? session.size - index * MODEL_UPLOAD_CHUNK_SIZE
        : MODEL_UPLOAD_CHUNK_SIZE;
    if (chunk?.length !== expected)
      throw new BadRequestException(`Chunk ${index} must be ${expected} bytes`);
    await writeFile(join(session.directory, `${index}.part`), chunk);
    session.received.add(index);
    session.expiresAt = Date.now() + UPLOAD_TTL_MS;
  }

  /** Starts storing the joined file; repeated calls report the same upload. */
  complete(
    projectId: string,
    uploadId: string,
    quality: CadQuality,
    userId: string,
  ): ModelUploadStatus {
    const session = this.session(projectId, uploadId, userId);
    if (session.received.size !== session.chunkCount) {
      throw new BadRequestException(
        `Missing chunks: ${session.chunkCount - session.received.size} of ${session.chunkCount}`,
      );
    }
    session.processing ??= this.process(session, quality);
    return this.statusOf(session);
  }

  /** Progress of a completed upload: the stored asset, or the error the upload failed with. */
  status(
    projectId: string,
    uploadId: string,
    userId: string,
  ): ModelUploadStatus {
    return this.statusOf(this.session(projectId, uploadId, userId));
  }

  private statusOf(session: UploadSession): ModelUploadStatus {
    if (session.error) throw session.error;
    if (session.result) return { status: 'done', asset: session.result };
    if (!session.processing)
      throw new ConflictException('The upload has not been completed');
    return { status: 'processing' };
  }

  private async process(session: UploadSession, quality: CadQuality) {
    const started = Date.now();
    try {
      // Chunks are read straight into one buffer: a 5 GB model is held once, not twice.
      const content = Buffer.allocUnsafe(session.size);
      let offset = 0;
      for (let index = 0; index < session.chunkCount; index++) {
        const file = await openFile(
          join(session.directory, `${index}.part`),
          'r',
        );
        try {
          const { size } = await file.stat();
          await file.read(content, offset, size, 0);
          offset += size;
        } finally {
          await file.close();
        }
      }
      session.result = await this.modelAssets.store(
        session.projectId,
        session.fileName,
        content,
        quality,
        session.userId,
      );
      this.projectChanges.emit({
        projectId: session.projectId,
        scope: 'library',
      });
    } catch (error) {
      const message =
        error instanceof HttpException
          ? JSON.stringify(error.getResponse())
          : String(error);
      this.logger.warn(
        `Model upload ${session.fileName} (${session.size} B) failed after ${Date.now() - started} ms: ${message}`,
      );
      session.error =
        error instanceof HttpException
          ? error
          : new InternalServerErrorException('The model could not be stored');
    } finally {
      session.expiresAt = Date.now() + UPLOAD_TTL_MS;
      await rm(session.directory, { recursive: true, force: true });
    }
  }

  private session(projectId: string, uploadId: string, userId: string) {
    const session = this.sessions.get(uploadId);
    const expired =
      session &&
      session.expiresAt < Date.now() &&
      !(session.processing && !session.result && !session.error);
    if (
      !session ||
      session.projectId !== projectId ||
      session.userId !== userId ||
      expired
    ) {
      throw new NotFoundException('Upload not found or expired');
    }
    return session;
  }

  private async dropExpired() {
    const now = Date.now();
    // A file still being stored is kept until it finishes.
    const expired = [...this.sessions].filter(
      ([, session]) =>
        session.expiresAt < now &&
        (!session.processing || session.result || session.error),
    );
    await Promise.all(expired.map(([id]) => this.drop(id)));
  }

  private async drop(uploadId: string) {
    const session = this.sessions.get(uploadId);
    this.sessions.delete(uploadId);
    if (session) await rm(session.directory, { recursive: true, force: true });
  }
}
