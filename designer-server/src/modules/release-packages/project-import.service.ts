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
import { Prisma, ProjectStatus, TranslationStatus } from '@prisma/client';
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
import { ModbusAddressError } from '../datasources/modbus/modbus-address';
import { isModbusType } from '../datasources/modbus/modbus.constants';
import { normalizeModbusTag } from '../datasources/modbus/modbus-tag';
import { DocumentsService } from '../hmi/documents.service';
import { checksum } from '../hmi/hmi-errors';
import { DEFAULT_RUNTIME_ROLES } from '../runtime/runtime.constants';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import type { CommitProjectImportDto } from './dto/project-import.dto';
import { parseProjectPackage } from './package-parse';
import { packageError, readPackageZip } from './package-zip';
import type { PackageManifest, ProjectPackage } from './package.types';
import {
  remapProjectPackage,
  type ImportWarning,
} from './project-import-remap';
import {
  isValidMeshFile,
  meshFormatOf,
  MESH_FORMATS,
  type MeshFormat,
} from '../hmi/model-files';
import { ReleaseStorage } from './release-storage';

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
    // The imported project is new and owns no connection yet: a package
    // connection is either created in it or left unconfigured.
    const choices = new Map(
      (dto.datasourceMappings ?? []).map((mapping) => [
        mapping.sourceId.toLowerCase(),
        mapping,
      ]),
    );
    const mapping = new Map<string, string | null>();
    const created: Array<{
      id: string;
      name: string;
      type: string;
      externalId: string;
    }> = [];
    const usedNames = new Set<string>();
    for (const datasource of data.datasources) {
      if (!data.tags.some((tag) => tag.datasourceId === datasource.id))
        continue;
      const choice = choices.get(datasource.id.toLowerCase());
      if (!choice)
        throw new BadRequestException({
          message: `Choose a connection for "${datasource.name}" or leave it unconfigured`,
          code: 'IMPORT_MAPPING_REQUIRED',
        });
      if (choice.targetId)
        throw new BadRequestException({
          message: `Connection ${choice.targetId} does not exist in the imported project`,
          code: 'IMPORT_MAPPING_INVALID',
        });
      if (choice.createConnection !== true) {
        mapping.set(datasource.id, null);
        continue;
      }
      const id = randomUUID();
      mapping.set(datasource.id, id);
      created.push({
        id,
        name: uniqueConnectionName(datasource.name, usedNames),
        type: datasource.type.trim().toUpperCase(),
        externalId: datasource.externalId ?? '',
      });
    }
    // Modbus tags carry their whole address in the package: reject tampered ones.
    const modbusSources = new Set(
      data.datasources
        .filter((datasource) => isModbusType(datasource.type))
        .map((datasource) => datasource.id),
    );
    for (const tag of data.tags) {
      if (
        !modbusSources.has(tag.datasourceId) ||
        mapping.get(tag.datasourceId) == null
      )
        continue;
      try {
        normalizeModbusTag({
          address: tag.address,
          dataType: tag.dataType,
          access: tag.access,
          metadata: isRecord(tag.config) ? tag.config : undefined,
        });
      } catch (error) {
        if (error instanceof ModbusAddressError)
          throw packageError(
            `Tag "${tag.name}": ${error.message}`,
            'PACKAGE_INVALID_DATA',
          );
        throw error;
      }
    }
    const projectId = randomUUID();
    const projectUploads = join(this.storage.uploadRoot, 'projects', projectId);
    const presetIds = new Map<string, string>();
    const urls = new Map<string, string>();
    const writes: Array<{ path: string; source: string; model?: MeshFormat }> =
      [];
    // 3D models (GLB, STL, OBJ) keep their format; every other file is an image re-encoded to WebP.
    for (const asset of data.assets) {
      const id = randomUUID();
      const model = meshFormatOf(asset.url);
      const extension = model ? MESH_FORMATS[model].extension : '.webp';
      presetIds.set(asset.id, id);
      urls.set(
        asset.url,
        `/uploads/projects/${projectId}/assets/${id}${extension}`,
      );
      writes.push({
        path: join(projectUploads, 'assets', `${id}${extension}`),
        source: asset.file,
        model,
      });
    }
    for (const item of data.media) {
      if (urls.has(item.url)) continue;
      const model = meshFormatOf(item.url);
      const name = `${randomUUID()}${model ? MESH_FORMATS[model].extension : '.webp'}`;
      urls.set(item.url, `/uploads/projects/${projectId}/imported/${name}`);
      writes.push({
        path: join(projectUploads, 'imported', name),
        source: item.file,
        model,
      });
    }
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
      await this.prisma.$transaction(
        async (tx) => {
          await tx.project.create({
            data: {
              id: projectId,
              name,
              ...(dto.code?.trim()
                ? { code: dto.code.trim().toUpperCase() }
                : {}),
              description: data.project.description,
              ownerId: user.id,
              status: ProjectStatus.STOPPED,
              screenWidth: data.project.screenWidth,
              screenHeight: data.project.screenHeight,
              // Runtime accounts are never imported: no registration until an admin changes it.
              runtimeAuthMode: 'PROJECT',
              runtimeAllowRegister: false,
            },
          });
          await tx.projectMember.create({
            data: { projectId, userId: user.id, permission: 'ADMIN' },
          });

          const languages = data.languages.length
            ? data.languages
            : [{ locale: 'vi', displayName: 'Tiếng Việt', isDefault: true }];
          const hasDefault = languages.some((language) => language.isDefault);
          await tx.projectLanguage.createMany({
            data: languages.map((language, index) => ({
              projectId,
              locale: language.locale,
              displayName: language.displayName,
              isDefault: hasDefault ? language.isDefault : index === 0,
            })),
          });

          if (remapped.runtimeRoles.length) {
            await tx.projectRuntimeRole.createMany({
              data: remapped.runtimeRoles.map((role) => ({
                id: role.id,
                projectId,
                code: role.code,
                name: role.name,
                description: role.description,
                permissions: role.permissions,
                isSystem: DEFAULT_RUNTIME_ROLES.some(
                  (item) => item.code === role.code,
                ),
                sortOrder: role.sortOrder,
              })),
            });
            if (remapped.defaultRoleId)
              await tx.project.update({
                where: { id: projectId },
                data: { runtimeDefaultRoleId: remapped.defaultRoleId },
              });
          } else {
            await tx.projectRuntimeRole.createMany({
              data: DEFAULT_RUNTIME_ROLES.map((role) => ({
                projectId,
                ...role,
              })),
            });
          }

          if (remapped.codeAssets.length)
            await tx.projectCodeAsset.createMany({
              data: remapped.codeAssets.map((asset) => ({
                id: asset.id,
                projectId,
                kind: asset.kind,
                name: asset.name,
                source: asset.source,
              })),
            });

          const publishedAt = new Date();
          for (const component of remapped.components) {
            if (component.kind !== 'template' && component.kind !== 'composite')
              throw packageError(
                `Component "${component.name}" has an unsupported kind ${component.kind}`,
                'PACKAGE_INVALID_DATA',
              );
            await tx.componentDefinition.create({
              data: {
                id: component.id,
                projectId,
                key: component.key,
                kind: component.kind,
                name: component.name,
                category: component.category,
                description: component.description,
                origin: 'USER',
                createdById: user.id,
                versions: {
                  // Releases only contain published versions; they stay immutable.
                  create: component.versions.map((version) => ({
                    version: version.version,
                    status: 'PUBLISHED',
                    source: version.source as Prisma.InputJsonValue,
                    checksum: checksum(version.source),
                    createdById: user.id,
                    publishedAt,
                    publishedById: user.id,
                  })),
                },
              },
            });
          }

          // Connections first: tags reference them through (project_id, datasource_id).
          if (created.length)
            await tx.datasource.createMany({
              data: created.map((datasource) => ({
                ...datasource,
                projectId,
                status: 'ACTIVE',
                config: {},
              })),
            });
          if (remapped.tags.length)
            await tx.tag.createMany({
              data: remapped.tags.map((tag) => ({
                id: tag.id,
                projectId,
                datasourceId: tag.datasourceId,
                externalId: tag.externalId,
                name: tag.name,
                address: tag.address,
                dataType: tag.dataType,
                access: tag.access,
                unit: tag.unit,
                config: (tag.config ?? {}) as Prisma.InputJsonValue,
              })),
            });

          await tx.screen.createMany({
            data: remapped.screens.map((screen) => ({
              id: screen.id,
              projectId,
              name: screen.name,
              description: screen.description,
              type: screen.type,
              width: screen.width,
              height: screen.height,
              isStartup: screen.id === remapped.defaultScreenId,
              background: screen.background,
              config: (screen.config ?? {}) as Prisma.InputJsonValue,
            })),
          });
          if (remapped.loginScreenId)
            await tx.project.update({
              where: { id: projectId },
              data: { runtimeLoginScreenId: remapped.loginScreenId },
            });
          // Startup screens of roles once the screens exist.
          for (const role of remapped.runtimeRoles)
            if (role.startupScreenId)
              await tx.projectRuntimeRole.update({
                where: { id: role.id },
                data: { startupScreenId: role.startupScreenId },
              });
          // The imported project gets its own (empty) runtime account schema.
          await this.runtimeStore?.ensure(projectId, tx);

          if (remapped.assets.length)
            await tx.projectAsset.createMany({
              data: remapped.assets.map((asset, index) => {
                const written = sizes.get(data.assets[index].file);
                return {
                  id: asset.id,
                  projectId,
                  name: asset.name,
                  kind: asset.kind,
                  url: asset.url,
                  mimeType: (() => {
                    const model = meshFormatOf(data.assets[index].url);
                    return model ? MESH_FORMATS[model].mimeType : 'image/webp';
                  })(),
                  size: written?.size ?? asset.size,
                  width: written?.width ?? asset.width,
                  height: written?.height ?? asset.height,
                  createdById: user.id,
                };
              }),
            });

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

          // Project glossary: project-wide terms, the project is new so keys cannot clash.
          if (remapped.glossary.length)
            await tx.projectGlossaryTerm.createMany({
              data: remapped.glossary.map((term, sortOrder) => ({
                projectId,
                key: term.key,
                texts: term.texts as Prisma.InputJsonObject,
                sortOrder,
              })),
            });

          // Translations of the package win over the source texts the projection just wrote.
          if (remapped.translations.length) {
            const widgets = new Set(
              (
                await tx.widget.findMany({
                  where: { screen: { projectId } },
                  select: { id: true },
                })
              ).map((widget) => widget.id),
            );
            const rows = remapped.translations.filter((translation) =>
              widgets.has(translation.widgetId),
            );
            if (rows.length < remapped.translations.length)
              warnings.push({
                code: 'TRANSLATIONS_SKIPPED',
                message: `${remapped.translations.length - rows.length} translations refer to elements without a widget`,
                params: { count: remapped.translations.length - rows.length },
              });
            const keys = new Set(
              rows.map(
                (row) => `${row.widgetId}|${row.property}|${row.locale}`,
              ),
            );
            const existing = await tx.widgetTranslation.findMany({
              where: { projectId },
              select: {
                id: true,
                widgetId: true,
                property: true,
                locale: true,
              },
            });
            const replaced = existing
              .filter((row) =>
                keys.has(`${row.widgetId}|${row.property}|${row.locale}`),
              )
              .map((row) => row.id);
            if (replaced.length)
              await tx.widgetTranslation.deleteMany({
                where: { id: { in: replaced } },
              });
            await tx.widgetTranslation.createMany({
              data: rows.map((row) => ({
                projectId,
                widgetId: row.widgetId,
                property: row.property,
                locale: row.locale,
                value: row.value,
                status: row.status as TranslationStatus,
                sourceValue: row.sourceValue ?? row.value,
              })),
            });
          }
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

/** Name unique within the imported project (same normalization as the connection API). */
function uniqueConnectionName(name: string, used: Set<string>): string {
  const key = (value: string) => value.normalize('NFKC').trim().toLowerCase();
  const base = name.trim() || 'Connection';
  let candidate = base.slice(0, 200);
  for (let index = 2; used.has(key(candidate)); index += 1) {
    const suffix = ` (${index})`;
    candidate = `${base.slice(0, 200 - suffix.length)}${suffix}`;
  }
  used.add(key(candidate));
  return candidate;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
