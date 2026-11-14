/** Plans of ProjectImportService.commit: connections to create and files to write. */
import { MeshFormat, meshFormatOf, MESH_FORMATS } from '../hmi/model-files';
import type { VideoFormat } from '../screens/screen-videos.service';
import { isModbusType } from '../datasources/modbus/modbus.constants';
import { normalizeModbusTag } from '../datasources/modbus/modbus-tag';
import { ModbusAddressError } from '../datasources/modbus/modbus-address';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import type { CommitProjectImportDto } from './dto/project-import.dto';
import { packageError } from './package-zip';
import type { ProjectPackage } from './package.types';

/** A connection created in the imported project for a package connection. */
export interface ImportedConnection {
  id: string;
  name: string;
  type: string;
  externalId: string;
}

/** Package connection -> new connection id (null: left unconfigured), and the connections to create. */
export function planImportConnections(
  dto: CommitProjectImportDto,
  data: ProjectPackage,
) {
  // The imported project is new and owns no connection yet: a package
  // connection is either created in it or left unconfigured.
  const choices = new Map(
    (dto.datasourceMappings ?? []).map((mapping) => [
      mapping.sourceId.toLowerCase(),
      mapping,
    ]),
  );
  const mapping = new Map<string, string | null>();
  const created: ImportedConnection[] = [];
  const usedNames = new Set<string>();
  for (const datasource of data.datasources) {
    if (!data.tags.some((tag) => tag.datasourceId === datasource.id)) continue;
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
  return { mapping, created };
}

/** Video container of a media URL by its extension (VIDEO widget uploads keep their format). */
export function videoFormatOfUrl(url: string): VideoFormat | undefined {
  const extension = /\.([a-z0-9]+)$/i.exec(url)?.[1]?.toLowerCase();
  return extension === 'mp4' || extension === 'webm' ? extension : undefined;
}

/** New ids and URLs of the package files, and where each one is written. */
export function planImportFiles(
  data: ProjectPackage,
  projectId: string,
  projectUploads: string,
) {
  const presetIds = new Map<string, string>();
  const urls = new Map<string, string>();
  const writes: Array<{
    path: string;
    source: string;
    model?: MeshFormat;
    video?: VideoFormat;
  }> = [];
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
    // Videos of VIDEO widgets keep their container too (checked by their first bytes on import).
    const video = model ? undefined : videoFormatOfUrl(item.url);
    const extension = model
      ? MESH_FORMATS[model].extension
      : video
        ? `.${video}`
        : '.webp';
    const name = `${randomUUID()}${extension}`;
    urls.set(item.url, `/uploads/projects/${projectId}/imported/${name}`);
    writes.push({
      path: join(projectUploads, 'imported', name),
      source: item.file,
      model,
      ...(video ? { video } : {}),
    });
  }
  return { presetIds, urls, writes };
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
