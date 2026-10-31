import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

/** designer-server/ (this file is src|dist/modules/release-packages/). */
export const SERVER_ROOT = resolve(__dirname, '../../..');

export function serverPath(value: string): string {
  return isAbsolute(value) ? resolve(value) : resolve(SERVER_ROOT, value);
}

/** True when `child` is `parent` or inside it (after resolution). */
export function isInside(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path === '' || (!path.startsWith('..') && !isAbsolute(path));
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertId(value: string, name: string) {
  if (!UUID_RE.test(value)) throw new Error(`Invalid ${name}`);
}

/**
 * Filesystem layout of release builds:
 *
 *   <RELEASE_STORAGE_DIR>/<projectId>/<releaseId>/{manifest.json, dist/, project/}
 *   <RELEASE_STORAGE_DIR>/<projectId>/.staging-<releaseId>-<random>/   (build in progress)
 *   <RELEASE_WORK_DIR>/imports/<importId>/                             (import sessions)
 *
 * Only `dist/` is served over HTTP.
 */
@Injectable()
export class ReleaseStorage {
  readonly root: string;
  readonly workDir: string;
  readonly templateDir: string;
  readonly uploadRoot: string;

  constructor(config: ConfigService) {
    this.root = serverPath(
      config.get<string>('RELEASE_STORAGE_DIR', 'storage/releases'),
    );
    this.workDir = serverPath(
      config.get<string>('RELEASE_WORK_DIR', 'storage/work'),
    );
    this.templateDir = serverPath(
      config.get<string>(
        'RUNTIME_TEMPLATE_DIR',
        '../designer-web/dist-runtime',
      ),
    );
    this.uploadRoot = serverPath(config.get<string>('UPLOAD_DIR', 'uploads'));
  }

  projectDir(projectId: string) {
    assertId(projectId, 'project id');
    return join(this.root, projectId);
  }

  releaseDir(projectId: string, releaseId: string) {
    assertId(releaseId, 'release id');
    return join(this.projectDir(projectId), releaseId);
  }

  distDir(projectId: string, releaseId: string) {
    return join(this.releaseDir(projectId, releaseId), 'dist');
  }

  stagingDir(projectId: string, releaseId: string, nonce: string) {
    assertId(releaseId, 'release id');
    return join(this.projectDir(projectId), `.staging-${releaseId}-${nonce}`);
  }

  importsDir() {
    return join(this.workDir, 'imports');
  }

  incomingDir() {
    return join(this.workDir, 'incoming');
  }

  /**
   * Absolute file of an `/uploads/...` URL, or null when the URL is not a plain
   * upload path (traversal, double slashes, other characters).
   */
  uploadFile(url: string): string | null {
    if (
      !/^\/uploads\/[A-Za-z0-9._\-/]+$/.test(url) ||
      url.includes('..') ||
      url.includes('//')
    )
      return null;
    const file = resolve(
      this.uploadRoot,
      url.slice('/uploads/'.length).split('/').join(sep),
    );
    return isInside(this.uploadRoot, file) && file !== this.uploadRoot
      ? file
      : null;
  }

  /** Paths in error messages and logs, without the server's directory layout. */
  sanitize(message: string): string {
    let text = message;
    for (const [path, label] of [
      [this.root, '<release-storage>'],
      [this.workDir, '<work>'],
      [this.templateDir, '<runtime-template>'],
      [this.uploadRoot, '<uploads>'],
      [SERVER_ROOT, '<server>'],
    ] as const) {
      text = text.split(path).join(label);
    }
    return text.replace(/\s+/g, ' ').trim().slice(0, 1000);
  }
}
