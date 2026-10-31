import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, ProjectStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { sharp } from '../../common/utils/sharp';
import { PrismaService } from '../../database/prisma.service';
import { isUuid } from '../../hmi-core';
import { DocumentsService } from '../hmi/documents.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import type { CommitProjectImportDto } from './dto/project-import.dto';
import { parseProjectPackage } from './package-parse';
import { packageError, readPackageZip } from './package-zip';
import type { PackageManifest, ProjectPackage } from './package.types';
import {
  remapProjectPackage,
  type ImportWarning,
} from './project-import-remap';
import { isValidMeshFile, type MeshFormat } from '../hmi/model-files';
import { ReleaseStorage } from './release-storage';
import { planImportConnections, planImportFiles } from './project-import-plan';
import {
  writeImportedAssets,
  writeImportedProject,
  writeImportedTagsAndScreens,
  writeImportedTranslations,
} from './project-import-writes';

const SESSION_TTL_MS = 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const SESSION_FILE = 'session.json';
const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

interface ImportSession {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  manifest: PackageManifest;
  data: ProjectPackage;
  /** Package path -> extracted file (inside the session folder). */
  files: Record<string, string>;
}

/**
 * Import of a project package as a new project, in two steps:
 *
 * 1. `inspect`: the uploaded ZIP is validated (limits, paths, manifest,
 *    checksums, data) and kept as a private session of the user; nothing is
 *    written to the database and nothing from `dist/` is extracted or served.
 * 2. `commit`: with the connection mapping chosen by the user, every id is
 *    remapped and the project is created in one transaction. Image files are
 *    re-encoded before they are written; on any error the transaction rolls
 *    back and the written files are removed.
 *
 * The new project is STOPPED, unpublished, has the importer as ADMIN and no
 * runtime accounts; it is built with this server's Runtime when published.
 */
@Injectable()
export class ProjectImportService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectImportService.name);
  private readonly maxFiles: number;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReleaseStorage,
    private readonly documents: DocumentsService,
    config: ConfigService,
    @Optional() private readonly runtimeStore?: RuntimeStoreService,
  ) {
    this.maxFiles = config.get<number>('PROJECT_IMPORT_MAX_FILES', 5000);
  }

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanup(), CLEANUP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async inspect(zipPath: string | undefined, user: AuthUser) {
    if (!zipPath)
      throw new BadRequestException({
        message: 'A ZIP file is required',
        code: 'PACKAGE_REQUIRED',
      });
    const id = randomUUID();
    const folder = join(this.storage.importsDir(), id);
    try {
      const pkg = await readPackageZip(zipPath, join(folder, 'files'), {
        maxFiles: this.maxFiles,
      });
      const data = parseProjectPackage(pkg);
      const now = Date.now();
      const session: ImportSession = {
        id,
        userId: user.id,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
        manifest: pkg.manifest,
        data,
        files: Object.fromEntries(pkg.files),
      };
      await writeFile(join(folder, SESSION_FILE), JSON.stringify(session), {
        flag: 'wx',
      });
      return this.preview(session);
    } catch (error) {
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    } finally {
      await rm(zipPath, { force: true }).catch(() => undefined);
    }
  }

  async cancel(importId: string, user: AuthUser) {
    await this.load(importId, user);
    await rm(join(this.storage.importsDir(), importId), {
      recursive: true,
      force: true,
    });
    return { id: importId, cancelled: true };
  }

  async commit(importId: string, dto: CommitProjectImportDto, user: AuthUser) {
    const session = await this.load(importId, user);
    const { data } = session;
    const { mapping, created } = planImportConnections(dto, data);
    const projectId = randomUUID();
    const projectUploads = join(this.storage.uploadRoot, 'projects', projectId);
    const { presetIds, urls, writes } = planImportFiles(
      data,
      projectId,
      projectUploads,
    );
    const remapped = remapProjectPackage(data, {
      datasources: mapping,
      urls,
      presetIds,
    });
    const warnings: ImportWarning[] = [...remapped.warnings];

    try {
      // Files first (outside the transaction); removed again if anything fails.
      const sizes = new Map<
        string,
        { size: number; width?: number; height?: number }
      >();
      for (const write of writes) {
        const file = session.files[write.source];
        if (!file)
          throw packageError(
            `${write.source} is missing from the package`,
            'PACKAGE_CHECKSUM',
          );
        const image = write.model
          ? await this.checkModel(
              await readFile(file),
              write.model,
              write.source,
            )
          : await this.reencode(await readFile(file), write.source);
        await mkdir(join(write.path, '..'), { recursive: true });
        await writeFile(write.path, image.data, { flag: 'wx' });
        sizes.set(write.source, {
          size: image.data.length,
          width: image.width,
          height: image.height,
        });
      }

      const name = dto.name.trim();
      const writeContext = {
        projectId,
        name,
        dto,
        user,
        data,
        remapped,
        created,
        sizes,
        warnings,
      };
      await this.prisma.$transaction(
        async (tx) => {
          await writeImportedProject(tx, writeContext);
          await writeImportedTagsAndScreens(tx, writeContext);
          // The imported project gets its own (empty) runtime account schema.
          await this.runtimeStore?.ensure(projectId, tx);

          await writeImportedAssets(tx, writeContext);

          let documentWarnings = 0;
          for (const screen of remapped.screens) {
            const issues = await this.documents.importDocument(
              tx,
              projectId,
              screen.id,
              remapped.documents[screen.id],
              user.id,
            );
            documentWarnings += issues.length;
          }
          // Event handlers after their screens; tags that were not created stay as dangling ids (like bindings).
          if (remapped.eventHandlers.length)
            await tx.eventHandler.createMany({
              data: remapped.eventHandlers.map((handler) => ({
                id: handler.id,
                projectId,
                screenId: handler.screenId,
                event: handler.event,
                action: handler.action,
                target: handler.target,
                config: (handler.config ?? {}) as Prisma.InputJsonValue,
                sortOrder: handler.sortOrder,
              })),
            });
          if (documentWarnings)
            warnings.push({
              code: 'DOCUMENT_WARNINGS',
              message: `${documentWarnings} design warnings (e.g. bindings to tags that were not created)`,
              params: { count: documentWarnings },
            });
          await writeImportedTranslations(tx, writeContext);
        },
        { timeout: 120_000 },
      );
    } catch (error) {
      await rm(projectUploads, { recursive: true, force: true }).catch(
        () => undefined,
      );
      throw error;
    }

    await rm(join(this.storage.importsDir(), importId), {
      recursive: true,
      force: true,
    }).catch(() => undefined);
    this.logger.log(
      `Project ${projectId} imported from release ${session.manifest.release.version} by ${user.id}`,
    );
    return {
      project: {
        id: projectId,
        name: dto.name.trim(),
        status: ProjectStatus.STOPPED,
      },
      warnings,
    };
  }

  /** Same policy as model uploads: the bytes must match the format. */
  private async checkModel(
    input: Buffer,
    format: MeshFormat,
    name: string,
  ): Promise<{ data: Buffer; width?: number; height?: number }> {
    if (!isValidMeshFile(format, input))
      throw packageError(
        `${name} is not a valid ${format.toUpperCase()} model`,
        'PACKAGE_INVALID_DATA',
      );
    return { data: input };
  }

  /** Same policy as uploads: only JPEG/PNG/WebP, re-encoded to WebP so no active content is stored. */
  private async reencode(input: Buffer, name: string) {
    if (input.length > MAX_IMAGE_BYTES)
      throw packageError(`${name} is too large`, 'PACKAGE_INVALID_DATA');
    try {
      const image = sharp(input, {
        failOn: 'warning',
        limitInputPixels: 40_000_000,
      });
      const metadata = await image.metadata();
      if (!metadata.format || !ALLOWED_IMAGE_FORMATS.has(metadata.format))
        throw new Error('format');
      const result = await image
        .rotate()
        .webp({ quality: 86 })
        .toBuffer({ resolveWithObject: true });
      return {
        data: result.data,
        width: result.info.width,
        height: result.info.height,
      };
    } catch {
      throw packageError(
        `${name} is not a supported image (JPEG, PNG or WebP)`,
        'PACKAGE_INVALID_DATA',
      );
    }
  }

  private async load(importId: string, user: AuthUser): Promise<ImportSession> {
    if (!isUuid(importId)) throw new NotFoundException('Import not found');
    let session: ImportSession;
    try {
      session = JSON.parse(
        await readFile(
          join(this.storage.importsDir(), importId, SESSION_FILE),
          'utf8',
        ),
      ) as ImportSession;
    } catch {
      throw new NotFoundException(
        'Import not found or expired; upload the package again',
      );
    }
    // Sessions are private to the user who uploaded the package.
    if (session.userId !== user.id)
      throw new NotFoundException(
        'Import not found or expired; upload the package again',
      );
    if (Date.parse(session.expiresAt) < Date.now()) {
      await rm(join(this.storage.importsDir(), importId), {
        recursive: true,
        force: true,
      }).catch(() => undefined);
      throw new NotFoundException(
        'Import not found or expired; upload the package again',
      );
    }
    return session;
  }

  private async preview(session: ImportSession) {
    const { data, manifest } = session;
    const dryRun = remapProjectPackage(data, {
      datasources: new Map(),
      urls: new Map(),
    });
    return {
      importId: session.id,
      expiresAt: session.expiresAt,
      package: {
        packageFormat: manifest.packageFormat,
        builtAt: manifest.builtAt,
        release: {
          version: manifest.release.version,
          createdAt: manifest.release.createdAt,
          note: manifest.release.note,
        },
        runtime: manifest.runtime,
      },
      project: {
        name: data.project.name,
        code: data.project.code,
        description: data.project.description,
        screenWidth: data.project.screenWidth,
        screenHeight: data.project.screenHeight,
        screens: data.screens.length,
        components: data.components.length,
        codeAssets: data.codeAssets.length,
        assets: data.assets.length + data.media.length,
        languages: data.languages.map((language) => language.locale),
        tags: data.tags.length,
        runtimeRoles: data.runtimeRoles.length,
      },
      datasources: data.datasources
        .map((datasource) => ({
          id: datasource.id,
          name: datasource.name,
          type: datasource.type,
          tagCount: data.tags.filter(
            (tag) => tag.datasourceId === datasource.id,
          ).length,
        }))
        .filter((datasource) => datasource.tagCount > 0),
      warnings: dryRun.warnings.filter(
        (warning) => warning.code !== 'DATASOURCE_UNMAPPED',
      ),
    };
  }

  /** Expired import sessions and abandoned uploads. */
  async cleanup() {
    for (const folder of [
      this.storage.importsDir(),
      this.storage.incomingDir(),
    ]) {
      const entries = await readdir(folder).catch(() => [] as string[]);
      for (const entry of entries) {
        const path = join(folder, entry);
        const info = await stat(path).catch(() => null);
        if (info && Date.now() - info.mtimeMs > SESSION_TTL_MS)
          await rm(path, { recursive: true, force: true }).catch(
            () => undefined,
          );
      }
    }
  }
}
