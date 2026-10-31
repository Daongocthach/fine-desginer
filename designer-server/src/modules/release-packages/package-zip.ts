import {
  BadRequestException,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as yauzl from 'yauzl';
import {
  MANIFEST_FILE,
  PACKAGE_KIND,
  SUPPORTED_PACKAGE_FORMATS,
  type PackageManifest,
} from './package.types';

export interface PackageLimits {
  maxFiles: number;
}

/** Files of a validated package: JSON documents in memory, binary files extracted to `filesDir` (never served). */
export interface ReadPackage {
  manifest: PackageManifest;
  json: Map<string, Buffer>;
  /** Package path (project/assets/..., project/media/...) -> extracted file. */
  files: Map<string, string>;
}

export const MAX_JSON_FILE_BYTES = 64 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024;
const MAX_PATH_LENGTH = 400;
/** Compression ratio above which a large entry is treated as a ZIP bomb. */
const MAX_RATIO = 200;
const S_IFMT = 0o170000;
const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;

export function packageError(message: string, code = 'PACKAGE_INVALID') {
  return new BadRequestException({ message, code });
}

/**
 * Accepted entry names: manifest.json, dist/... and project/... with plain
 * segments only (no absolute paths, drive letters, backslashes, `.`/`..`
 * segments, hidden files or control characters).
 */
export function isSafeEntryName(name: string): boolean {
  if (!name || name.length > MAX_PATH_LENGTH) return false;
  if (name === MANIFEST_FILE) return true;
  if (!/^(dist|project)\/[A-Za-z0-9._\-/]+$/.test(name)) return false;
  const segments = name.split('/');
  return segments.every((segment, index) =>
    segment === '' ? index === segments.length - 1 : !segment.startsWith('.'),
  );
}

function openZip(path: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) =>
    yauzl.open(
      path,
      {
        lazyEntries: true,
        autoClose: true,
        strictFileNames: true,
        validateEntrySizes: true,
        decodeStrings: true,
      },
      (error, zip) =>
        error || !zip
          ? reject(packageError('The file is not a valid ZIP archive'))
          : resolve(zip),
    ),
  );
}

function openEntry(zip: yauzl.ZipFile, entry: yauzl.Entry): Promise<Readable> {
  return new Promise((resolve, reject) =>
    zip.openReadStream(entry, (error, stream) =>
      error || !stream
        ? reject(error ?? new Error('read failed'))
        : resolve(stream),
    ),
  );
}

/**
 * Reads and validates a package ZIP: entry names, types and sizes, the
 * manifest (kind, supported format) and the checksum of every file. Fails
 * before any data is written to the database; nothing from `dist/` is
 * extracted or executed.
 */
export async function readPackageZip(
  zipPath: string,
  filesDir: string,
  limits: PackageLimits,
): Promise<ReadPackage> {
  const zip = await openZip(zipPath);
  if (zip.entryCount > limits.maxFiles + 200) {
    zip.close();
    throw new PayloadTooLargeException({
      message: `The package has more than ${limits.maxFiles} files`,
      code: 'PACKAGE_TOO_MANY_FILES',
    });
  }
  const hashes = new Map<string, { size: number; sha256: string }>();
  const json = new Map<string, Buffer>();
  const files = new Map<string, string>();
  let fileCount = 0;
  let extracted = 0;
  await mkdir(filesDir, { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const fail = (error: unknown) => {
      try {
        zip.close();
      } catch {
        // already closed
      }
      reject(error);
    };
    zip.on('error', () => fail(packageError('The ZIP archive is damaged')));
    zip.on('end', () => resolve());
    zip.on('entry', (entry: yauzl.Entry) => {
      void (async () => {
        const name = entry.fileName;
        const type = (entry.externalFileAttributes >>> 16) & S_IFMT;
        const directory = name.endsWith('/');
        if (!isSafeEntryName(name))
          throw packageError(
            `Unsafe or unexpected path in the package: ${name.slice(0, 120)}`,
            'PACKAGE_UNSAFE_PATH',
          );
        if (type !== 0 && type !== S_IFREG && type !== S_IFDIR)
          throw packageError(
            `Links and special files are not allowed: ${name.slice(0, 120)}`,
            'PACKAGE_UNSAFE_PATH',
          );
        if (entry.isEncrypted())
          throw packageError('Encrypted ZIP entries are not supported');
        if (directory) return zip.readEntry();
        if (hashes.has(name))
          throw packageError(`Duplicate entry ${name.slice(0, 120)}`);
        fileCount += 1;
        if (fileCount > limits.maxFiles)
          throw new PayloadTooLargeException({
            message: `The package has more than ${limits.maxFiles} files`,
            code: 'PACKAGE_TOO_MANY_FILES',
          });
        if (
          entry.uncompressedSize > 1024 * 1024 &&
          entry.uncompressedSize / Math.max(1, entry.compressedSize) > MAX_RATIO
        )
          throw packageError(
            `Suspicious compression ratio for ${name.slice(0, 120)}`,
            'PACKAGE_UNSAFE_PATH',
          );
        const isJson =
          name === MANIFEST_FILE || /^project\/[^/]+\.json$/.test(name);
        const isBinary = /^project\/(assets|media)\/[^/]+$/.test(name);
        if (
          isJson &&
          entry.uncompressedSize >
            (name === MANIFEST_FILE ? MAX_MANIFEST_BYTES : MAX_JSON_FILE_BYTES)
        )
          throw new PayloadTooLargeException({
            message: `${name} is too large`,
            code: 'PACKAGE_TOO_LARGE',
          });

        const hash = createHash('sha256');
        let size = 0;
        const chunks: Buffer[] = [];
        // Counts the real bytes: declared sizes are not trusted (validateEntrySizes checks them too).
        const meter = new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            size += chunk.length;
            if (size > entry.uncompressedSize)
              return callback(
                packageError(
                  `Entry ${name.slice(0, 120)} is larger than declared`,
                ),
              );
            hash.update(chunk);
            if (isJson) chunks.push(chunk);
            callback(null, isBinary ? chunk : undefined);
          },
        });
        const stream = await openEntry(zip, entry);
        if (isBinary) {
          extracted += 1;
          const target = join(
            filesDir,
            `${String(extracted).padStart(6, '0')}.bin`,
          );
          await pipeline(
            stream,
            meter,
            createWriteStream(target, { flags: 'wx' }),
          );
          files.set(name, target);
        } else {
          meter.resume();
          await pipeline(stream, meter);
        }
        hashes.set(name, { size, sha256: hash.digest('hex') });
        if (isJson) json.set(name, Buffer.concat(chunks));
        zip.readEntry();
      })().catch(fail);
    });
    zip.readEntry();
  });

  const manifestBuffer = json.get(MANIFEST_FILE);
  if (!manifestBuffer)
    throw packageError(
      'manifest.json is missing: this is not a FINE Designer package',
      'PACKAGE_INVALID',
    );
  let manifest: PackageManifest;
  try {
    manifest = JSON.parse(manifestBuffer.toString('utf8')) as PackageManifest;
  } catch {
    throw packageError('manifest.json is not valid JSON');
  }
  if (manifest?.kind !== PACKAGE_KIND)
    throw packageError('manifest.json is not a FINE Designer package manifest');
  if (!SUPPORTED_PACKAGE_FORMATS.includes(manifest.packageFormat))
    throw new UnprocessableEntityException({
      message: `Package format ${String(manifest.packageFormat)} is not supported by this server (supported: ${SUPPORTED_PACKAGE_FORMATS.join(', ')})`,
      code: 'PACKAGE_UNSUPPORTED_VERSION',
    });
  if (!Array.isArray(manifest.files))
    throw packageError('manifest.json has no file list');
  // Exactly the listed files: nothing missing, nothing extra, every checksum equal.
  const listed = new Set<string>();
  for (const file of manifest.files) {
    if (
      typeof file?.path !== 'string' ||
      file.path === MANIFEST_FILE ||
      !isSafeEntryName(file.path) ||
      file.path.endsWith('/')
    )
      throw packageError(
        'manifest.json lists an invalid path',
        'PACKAGE_UNSAFE_PATH',
      );
    listed.add(file.path);
    const actual = hashes.get(file.path);
    if (!actual)
      throw packageError(
        `${file.path.slice(0, 120)} is missing from the package`,
        'PACKAGE_CHECKSUM',
      );
    if (actual.size !== file.size || actual.sha256 !== file.sha256)
      throw packageError(
        `Checksum mismatch for ${file.path.slice(0, 120)}`,
        'PACKAGE_CHECKSUM',
      );
  }
  for (const name of hashes.keys()) {
    if (name !== MANIFEST_FILE && !listed.has(name))
      throw packageError(
        `${name.slice(0, 120)} is not listed in manifest.json`,
        'PACKAGE_CHECKSUM',
      );
  }
  return { manifest, json, files };
}
