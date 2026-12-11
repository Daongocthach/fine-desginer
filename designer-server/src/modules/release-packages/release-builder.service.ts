import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  lstat,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import {
  collectPackageData,
  type ReleasePackageData,
} from '../hmi/release-package-data';
import {
  MANIFEST_FILE,
  PACKAGE_FORMAT,
  PACKAGE_KIND,
  PROJECT_FILES,
  RUNTIME_CONFIG_FILE,
  type ManifestFile,
  type PackageManifest,
  type RuntimeReleaseConfig,
} from './package.types';
import { buildProjectPackage, releaseMediaUrls } from './project-package';
import { isInside, ReleaseStorage } from './release-storage';
import { compressReleaseGlb } from './release-glb';

export interface RuntimeTemplateInfo {
  name: string;
  version: string;
  buildId: string;
}

export interface BuildablePublication {
  id: string;
  projectId: string;
  sequence: number;
  version: string;
  format: number;
  note: string | null;
  createdAt: Date;
  snapshot: unknown;
  packageData: unknown;
  project: {
    code: string;
    name: string;
    screenWidth: number;
    screenHeight: number;
  };
}

export interface BuildResult {
  runtimeVersion: string;
  artifactChecksum: string;
  artifactSize: number;
}

export class ReleaseBuildError extends Error {}

/** Base URL of the static files of a release (only dist/ is served). */
export function releaseBaseUrl(projectId: string, releaseId: string) {
  return `/runtime-releases/${projectId}/${releaseId}/`;
}

const TEMPLATE_INFO_FILE = 'runtime-build.json';
const MAX_TEMPLATE_FILES = 5000;

const ICON_LINK_RE = /<link\s+rel="icon"[^>]*>/;

/** `dist/` path of an upload copied into a release (`/uploads/x` -> `media/x`). */
export function releaseMediaPath(url: string) {
  return `media/${url.slice('/uploads/'.length)}`;
}

/**
 * Points the favicon of the entry at `href` (relative to the release). Without
 * an icon link in the template (older builds) one is added to the head.
 */
function setFavicon(html: string, href: string) {
  const type = href.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  const link = `<link rel="icon" type="${type}" href="./${href}" />`;
  if (ICON_LINK_RE.test(html)) return html.replace(ICON_LINK_RE, link);
  return html.replace('</head>', `    ${link}\n  </head>`);
}

/**
 * Sets the runtime meta tags and the project's favicon (the template's
 * FinePro logo when it has none), then makes `./` references of the entry absolute.
 */
export function renderRuntimeIndex(
  html: string,
  values: {
    base: string;
    projectId: string;
    releaseId: string;
    /** `/uploads/...` favicon copied into the release's `dist/media/`. */
    faviconUrl?: string | null;
  },
): string {
  const setMeta = (source: string, name: string, value: string) => {
    const pattern = new RegExp(
      `(<meta\\s+name="${name}"\\s+content=")[^"]*(")`,
    );
    if (!pattern.test(source))
      throw new ReleaseBuildError(`Runtime template has no ${name} meta tag`);
    return source.replace(pattern, `$1${value}$2`);
  };
  let output = setMeta(html, 'fine-runtime-base', values.base);
  output = setMeta(output, 'fine-runtime-project', values.projectId);
  output = setMeta(output, 'fine-runtime-release', values.releaseId);
  if (values.faviconUrl)
    output = setFavicon(output, releaseMediaPath(values.faviconUrl));
  return output.replace(/(\s(?:src|href)=")\.\//g, `$1${values.base}`);
}

/**
 * Builds the package of one release into a staging folder, verifies it and
 * moves it to `<storage>/<projectId>/<releaseId>/` in one rename. The input is
 * only the immutable snapshot, the package data captured at publish time and
 * the prebuilt Runtime template; no draft data and no code from the project is
 * executed.
 */
@Injectable()
export class ReleaseBuilderService {
  constructor(
    private readonly storage: ReleaseStorage,
    private readonly prisma: PrismaService,
  ) {}

  async templateInfo(): Promise<RuntimeTemplateInfo> {
    let raw: string;
    try {
      raw = await readFile(
        join(this.storage.templateDir, TEMPLATE_INFO_FILE),
        'utf8',
      );
      await readFile(join(this.storage.templateDir, 'index.html'), 'utf8');
    } catch {
      throw new ReleaseBuildError(
        'The Runtime template is not built (run "npm run build:runtime" in designer-web and set RUNTIME_TEMPLATE_DIR)',
      );
    }
    const info = JSON.parse(raw) as Partial<RuntimeTemplateInfo>;
    if (typeof info.version !== 'string' || typeof info.buildId !== 'string')
      throw new ReleaseBuildError('Invalid Runtime template build info');
    return {
      name: typeof info.name === 'string' ? info.name : 'fine-runtime',
      version: info.version,
      buildId: info.buildId,
    };
  }

  async build(
    publication: BuildablePublication,
    signal: AbortSignal,
  ): Promise<BuildResult> {
    const template = await this.templateInfo();
    const runtimeVersion = `${template.version}+${template.buildId}`.slice(
      0,
      100,
    );
    const { projectId, id: releaseId } = publication;
    const staging = this.storage.stagingDir(
      projectId,
      releaseId,
      randomUUID().slice(0, 8),
    );
    const files: ManifestFile[] = [];
    const add = async (path: string, content: Buffer | string) => {
      signal.throwIfAborted();
      const buffer =
        typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
      const target = join(staging, ...path.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, buffer, { flag: 'wx' });
      files.push({
        path,
        size: buffer.length,
        sha256: createHash('sha256').update(buffer).digest('hex'),
      });
    };

    try {
      await mkdir(staging, { recursive: true });
      const base = releaseBaseUrl(projectId, releaseId);

      // dist/: the Runtime template with the release's entry, config and media.
      const snapshot = (publication.snapshot ?? {}) as {
        assets?: Record<string, string>;
        project?: { runtimeFaviconUrl?: string | null };
      };
      const mediaUrls = releaseMediaUrls(snapshot);
      const faviconUrl = snapshot.project?.runtimeFaviconUrl;
      for (const file of await this.templateFiles()) {
        const content = await readFile(
          join(this.storage.templateDir, ...file.split('/')),
        );
        if (file === 'index.html')
          await add(
            'dist/index.html',
            renderRuntimeIndex(content.toString('utf8'), {
              base,
              projectId,
              releaseId,
              faviconUrl:
                faviconUrl && mediaUrls.includes(faviconUrl)
                  ? faviconUrl
                  : null,
            }),
          );
        else await add(`dist/${file}`, content);
      }
      const mediaContent = new Map<string, Buffer>();
      for (const url of mediaUrls) {
        const content = await this.readUpload(url);
        mediaContent.set(url, content);
        // The runtime copy only: project/ keeps the uploaded model.
        await add(
          `dist/${releaseMediaPath(url)}`,
          url.toLowerCase().endsWith('.glb')
            ? await compressReleaseGlb(content)
            : content,
        );
      }
      const runtimeConfig: RuntimeReleaseConfig = {
        projectId,
        releaseId,
        version: publication.version,
        runtimeVersion,
        media: mediaUrls,
        assets: Object.fromEntries(
          Object.entries(snapshot.assets ?? {}).map(([id, url]) => [
            `asset:${id}`,
            url,
          ]),
        ),
      };
      await add(`dist/${RUNTIME_CONFIG_FILE}`, JSON.stringify(runtimeConfig));

      // project/: design data to import the release again.
      const packageData =
        (publication.packageData as ReleasePackageData | null) ??
        (await collectPackageData(
          this.prisma,
          projectId,
          publication.snapshot,
        ));
      const { data, files: projectFiles } = buildProjectPackage(
        publication,
        publication.project,
        packageData,
      );
      const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
      await add(PROJECT_FILES.project, json(data.project));
      await add(PROJECT_FILES.screens, json(data.screens));
      await add(PROJECT_FILES.documents, json(data.documents));
      await add(PROJECT_FILES.components, json(data.components));
      await add(PROJECT_FILES.codeAssets, json(data.codeAssets));
      await add(PROJECT_FILES.eventHandlers, json(data.eventHandlers));
      await add(PROJECT_FILES.languages, json(data.languages));
      await add(PROJECT_FILES.translations, json(data.translations));
      await add(PROJECT_FILES.glossary, json(data.glossary ?? []));
      await add(PROJECT_FILES.tags, json(data.tags));
      await add(PROJECT_FILES.datasources, json(data.datasources));
      await add(PROJECT_FILES.assets, json(data.assets));
      await add(PROJECT_FILES.media, json(data.media));
      for (const file of projectFiles)
        await add(
          file.file,
          mediaContent.get(file.url) ?? (await this.readUpload(file.url)),
        );

      files.sort((a, b) => a.path.localeCompare(b.path));
      const manifest: PackageManifest = {
        kind: PACKAGE_KIND,
        packageFormat: PACKAGE_FORMAT,
        builtAt: new Date().toISOString(),
        release: {
          id: releaseId,
          sequence: publication.sequence,
          version: publication.version,
          format: publication.format,
          note: publication.note,
          createdAt: publication.createdAt.toISOString(),
        },
        runtime: template,
        project: {
          id: projectId,
          name: data.project.name,
          code: data.project.code,
          screenWidth: data.project.screenWidth,
          screenHeight: data.project.screenHeight,
          screenCount: data.screens.length,
        },
        files,
      };
      const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
      await writeFile(join(staging, MANIFEST_FILE), manifestText, {
        flag: 'wx',
      });

      await this.verify(staging, manifest, releaseId);
      signal.throwIfAborted();

      // Commit: one rename. A folder left by an earlier attempt of this
      // release (never READY, the worker owns the build) is replaced.
      const target = this.storage.releaseDir(projectId, releaseId);
      await rm(target, { recursive: true, force: true });
      await rename(staging, target);
      return {
        runtimeVersion,
        artifactChecksum: createHash('sha256')
          .update(manifestText)
          .digest('hex'),
        artifactSize: files.reduce(
          (total, file) => total + file.size,
          manifestText.length,
        ),
      };
    } catch (error) {
      await rm(staging, { recursive: true, force: true }).catch(
        () => undefined,
      );
      throw error;
    }
  }

  /** Re-reads every file of the staging folder and checks it against the manifest. */
  async verify(folder: string, manifest: PackageManifest, releaseId: string) {
    const listed = new Set(manifest.files.map((file) => file.path));
    if (!listed.has('dist/index.html'))
      throw new ReleaseBuildError('The build has no dist/index.html');
    for (const file of manifest.files) {
      const content = await readFile(join(folder, ...file.path.split('/')));
      if (
        content.length !== file.size ||
        createHash('sha256').update(content).digest('hex') !== file.sha256
      )
        throw new ReleaseBuildError(`Checksum mismatch for ${file.path}`);
    }
    const index = await readFile(join(folder, 'dist', 'index.html'), 'utf8');
    if (!index.includes(`content="${releaseId}"`))
      throw new ReleaseBuildError(
        'dist/index.html is not bound to the release',
      );
    const actual = await this.walk(folder);
    const unexpected = actual.filter(
      (path) => path !== MANIFEST_FILE && !listed.has(path),
    );
    if (unexpected.length)
      throw new ReleaseBuildError(
        `Unexpected files in the build: ${unexpected.slice(0, 3).join(', ')}`,
      );
  }

  /** Relative paths of the template's regular files; symlinks are refused. */
  private async templateFiles(): Promise<string[]> {
    const files = await this.walk(this.storage.templateDir);
    if (files.length > MAX_TEMPLATE_FILES)
      throw new ReleaseBuildError('The Runtime template has too many files');
    return files.filter((file) => file !== TEMPLATE_INFO_FILE);
  }

  private async walk(root: string): Promise<string[]> {
    const result: string[] = [];
    const visit = async (folder: string) => {
      for (const entry of await readdir(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isSymbolicLink())
          throw new ReleaseBuildError(
            `Symbolic links are not allowed (${relative(root, path)})`,
          );
        if (entry.isDirectory()) await visit(path);
        else if (entry.isFile())
          result.push(relative(root, path).split(sep).join('/'));
      }
    };
    await visit(root);
    return result.sort();
  }

  /** Content of an upload used by the release; a missing file fails the build (no URL-only assets). */
  private async readUpload(url: string): Promise<Buffer> {
    const file = this.storage.uploadFile(url);
    if (!file)
      throw new ReleaseBuildError(
        `Invalid upload reference ${url.slice(0, 200)}`,
      );
    try {
      const stat = await lstat(file);
      if (!stat.isFile() || !isInside(this.storage.uploadRoot, file))
        throw new Error('not a file');
      return await readFile(file);
    } catch {
      throw new ReleaseBuildError(
        `File of ${url.slice(0, 200)} is missing; upload it again and publish`,
      );
    }
  }
}
