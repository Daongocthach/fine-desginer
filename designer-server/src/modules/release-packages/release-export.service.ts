import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { ZipFile } from 'yazl';
import { PrismaService } from '../../database/prisma.service';
import { MANIFEST_FILE, type PackageManifest } from './package.types';
import { ReleaseStorage } from './release-storage';

export interface ReleaseExport {
  fileName: string;
  stream: Readable;
  version: string;
}

async function hashFile(
  path: string,
): Promise<{ size: number; sha256: string }> {
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) {
    size += (chunk as Buffer).length;
    hash.update(chunk as Buffer);
  }
  return { size, sha256: hash.digest('hex') };
}

/** ASCII file name of the download: `<project-code>-<version>.zip`. */
export function exportFileName(code: string, version: string) {
  const safe = (value: string) =>
    value
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'project';
  return `${safe(code)}-${safe(version)}.zip`;
}

/**
 * Export of a READY release as a ZIP (manifest.json, dist/, project/). The ZIP
 * is streamed to the client; nothing is written into the immutable release
 * folder. The release is checked against its manifest (and the manifest
 * against the checksum recorded when it became READY) before anything is sent.
 */
@Injectable()
export class ReleaseExportService {
  private readonly logger = new Logger(ReleaseExportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReleaseStorage,
  ) {}

  async export(projectId: string, releaseId: string): Promise<ReleaseExport> {
    const release = await this.prisma.projectPublication.findFirst({
      where: { id: releaseId, projectId },
      select: {
        id: true,
        version: true,
        status: true,
        artifactChecksum: true,
        project: { select: { code: true } },
      },
    });
    if (!release) throw new NotFoundException('Release not found');
    if (release.status !== 'READY')
      throw new ConflictException({
        message:
          'Only a READY release can be exported; publish the project first',
        code: 'RELEASE_NOT_READY',
      });

    const folder = this.storage.releaseDir(projectId, releaseId);
    let manifestText: Buffer;
    try {
      manifestText = await readFile(join(folder, MANIFEST_FILE));
    } catch {
      throw this.corrupted(releaseId, 'manifest.json is missing');
    }
    if (
      createHash('sha256').update(manifestText).digest('hex') !==
      release.artifactChecksum
    )
      throw this.corrupted(releaseId, 'manifest checksum mismatch');
    const manifest = JSON.parse(
      manifestText.toString('utf8'),
    ) as PackageManifest;
    if (manifest.release?.id !== releaseId)
      throw this.corrupted(releaseId, 'manifest belongs to another release');
    for (const file of manifest.files) {
      if (
        !/^(dist|project)\/[A-Za-z0-9._\-/]+$/.test(file.path) ||
        file.path.includes('..')
      )
        throw this.corrupted(releaseId, `invalid path ${file.path}`);
      const actual = await hashFile(
        join(folder, ...file.path.split('/')),
      ).catch(() => null);
      if (!actual || actual.size !== file.size || actual.sha256 !== file.sha256)
        throw this.corrupted(releaseId, `file ${file.path} changed`);
    }

    const zip = new ZipFile();
    const mtime = new Date(manifest.builtAt);
    zip.addBuffer(manifestText, MANIFEST_FILE, { mtime });
    for (const file of manifest.files)
      zip.addFile(join(folder, ...file.path.split('/')), file.path, {
        mtime,
        mode: 0o100644,
      });
    zip.end();
    return {
      fileName: exportFileName(release.project.code, release.version),
      stream: zip.outputStream as Readable,
      version: release.version,
    };
  }

  private corrupted(releaseId: string, reason: string) {
    this.logger.error(`Release ${releaseId} cannot be exported: ${reason}`);
    return new InternalServerErrorException({
      message: 'The release files are damaged; build a new release',
      code: 'RELEASE_CORRUPTED',
    });
  }
}
