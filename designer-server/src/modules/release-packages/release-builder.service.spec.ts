import type { ConfigService } from '@nestjs/config';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../database/prisma.service';
import type { ReleasePackageData } from '../hmi/release-package-data';
import {
  ReleaseBuilderService,
  renderRuntimeIndex,
  type BuildablePublication,
} from './release-builder.service';
import { ReleaseStorage } from './release-storage';

const projectId = '10000000-0000-4000-8000-000000000001';
const releaseId = '20000000-0000-4000-8000-000000000001';
const screenId = '30000000-0000-4000-8000-000000000001';
const assetId = '40000000-0000-4000-8000-000000000001';
const assetUrl = `/uploads/projects/${projectId}/assets/${assetId}.webp`;

const TEMPLATE_HTML =
  '<!doctype html><html><head><meta name="fine-runtime-base" content="" /><meta name="fine-runtime-project" content="" />' +
  '<meta name="fine-runtime-release" content="" /><script type="module" src="./assets/runtime-abc.js"></script>' +
  '<link rel="stylesheet" href="./assets/runtime-abc.css"></head><body></body></html>';

const packageData: ReleasePackageData = {
  version: 1,
  capturedAt: new Date().toISOString(),
  project: {
    code: 'PRJ-1',
    description: null,
  },
  screens: {},
  tags: [],
  datasources: [],
  assets: [
    {
      id: assetId,
      name: 'logo',
      kind: 'IMAGE',
      url: assetUrl,
      mimeType: 'image/webp',
      size: 4,
      width: 1,
      height: 1,
    },
  ],
};

function publication(snapshot: unknown): BuildablePublication {
  return {
    id: releaseId,
    projectId,
    sequence: 1,
    version: '1.0.0',
    format: 2,
    note: null,
    createdAt: new Date(),
    snapshot,
    packageData,
    project: {
      code: 'PRJ-1',
      name: 'Line',
      screenWidth: 100,
      screenHeight: 100,
    },
  };
}

const snapshot = {
  format: 2,
  project: {
    id: projectId,
    name: 'Line',
    screenWidth: 100,
    screenHeight: 100,
    defaultScreenId: screenId,
  },
  screens: [
    {
      id: screenId,
      projectId,
      type: 'PAGE',
      name: 'Main',
      isStartup: true,
      width: 100,
      height: 100,
      background: null,
      config: {},
    },
  ],
  documents: {
    [screenId]: {
      schemaVersion: 1,
      revision: 1,
      screen: { width: 100, height: 100 },
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: 'root',
          type: 'container',
          placement: { kind: 'free', x: 0, y: 0 },
          size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
        },
      },
    },
  },
  components: {},
  assets: { [assetId]: assetUrl },
  writableTagIds: [],
  widgetsByScreen: { [screenId]: [] },
  languages: [],
  translations: [],
  codeAssets: [],
};

describe('ReleaseBuilderService', () => {
  let root: string;
  let storage: ReleaseStorage;
  let builder: ReleaseBuilderService;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'fine-build-'));
    const values: Record<string, string> = {
      RELEASE_STORAGE_DIR: join(root, 'releases'),
      RELEASE_WORK_DIR: join(root, 'work'),
      RUNTIME_TEMPLATE_DIR: join(root, 'template'),
      UPLOAD_DIR: join(root, 'uploads'),
    };
    storage = new ReleaseStorage({
      get: (key: string, fallback?: unknown) => values[key] ?? fallback,
    } as unknown as ConfigService);
    builder = new ReleaseBuilderService(storage, {} as PrismaService);
    await mkdir(join(root, 'template', 'assets'), { recursive: true });
    await writeFile(join(root, 'template', 'index.html'), TEMPLATE_HTML);
    await writeFile(
      join(root, 'template', 'assets', 'runtime-abc.js'),
      'console.log(1)',
    );
    await writeFile(
      join(root, 'template', 'assets', 'runtime-abc.css'),
      'body{}',
    );
    await writeFile(
      join(root, 'template', 'runtime-build.json'),
      JSON.stringify({
        name: 'fine-runtime',
        version: '1.0.0',
        buildId: 'abc',
      }),
    );
    await mkdir(join(root, 'uploads', 'projects', projectId, 'assets'), {
      recursive: true,
    });
    await writeFile(
      join(root, 'uploads', 'projects', projectId, 'assets', `${assetId}.webp`),
      Buffer.from([1, 2, 3, 4]),
    );
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('builds dist/, project/ and a manifest with checksums into the release folder', async () => {
    const result = await builder.build(
      publication(snapshot),
      new AbortController().signal,
    );
    const folder = storage.releaseDir(projectId, releaseId);
    const manifest = JSON.parse(
      await readFile(join(folder, 'manifest.json'), 'utf8'),
    );
    expect(result.runtimeVersion).toBe('1.0.0+abc');
    expect(manifest.release).toMatchObject({ id: releaseId, version: '1.0.0' });
    const paths = manifest.files.map((file: { path: string }) => file.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'dist/index.html',
        'dist/assets/runtime-abc.js',
        'dist/runtime-config.json',
        `dist/media/projects/${projectId}/assets/${assetId}.webp`,
        'project/documents.json',
        `project/assets/${assetId}.webp`,
      ]),
    );
    expect(paths).not.toContain('dist/runtime-build.json');
    const index = await readFile(join(folder, 'dist', 'index.html'), 'utf8');
    const base = `/runtime-releases/${projectId}/${releaseId}/`;
    expect(index).toContain(`content="${releaseId}"`);
    expect(index).toContain(`src="${base}assets/runtime-abc.js"`);
    const config = JSON.parse(
      await readFile(join(folder, 'dist', 'runtime-config.json'), 'utf8'),
    );
    expect(config).toMatchObject({
      releaseId,
      media: [assetUrl],
      assets: { [`asset:${assetId}`]: assetUrl },
    });
    // No staging folder is left behind.
    expect(
      (await readdir(storage.projectDir(projectId))).filter((name) =>
        name.startsWith('.staging'),
      ),
    ).toEqual([]);
  });

  it('fails without leaving files when an asset file is missing', async () => {
    await rm(
      join(root, 'uploads', 'projects', projectId, 'assets', `${assetId}.webp`),
    );
    await expect(
      builder.build(publication(snapshot), new AbortController().signal),
    ).rejects.toThrow(/missing/);
    expect(await readdir(storage.projectDir(projectId))).toEqual([]);
  });

  it('fails clearly when the Runtime template is not built', async () => {
    await rm(join(root, 'template', 'runtime-build.json'));
    await expect(
      builder.build(publication(snapshot), new AbortController().signal),
    ).rejects.toThrow(/Runtime template is not built/);
  });

  it('refuses symbolic links in the template', async () => {
    await symlink('/etc/hosts', join(root, 'template', 'assets', 'hosts'));
    await expect(
      builder.build(publication(snapshot), new AbortController().signal),
    ).rejects.toThrow(/Symbolic links/);
  });

  it('stops when the build is aborted (timeout)', async () => {
    const controller = new AbortController();
    controller.abort(new Error('The build took longer than 1 s'));
    await expect(
      builder.build(publication(snapshot), controller.signal),
    ).rejects.toThrow(/longer than/);
    expect(
      await readdir(storage.projectDir(projectId)).catch(() => []),
    ).toEqual([]);
  });

  it('renders the entry of the shared template', () => {
    const html = renderRuntimeIndex(TEMPLATE_HTML, {
      base: '/runtime-template/',
      projectId,
      releaseId: '',
    });
    expect(html).toContain('src="/runtime-template/assets/runtime-abc.js"');
    expect(html).toContain(
      `<meta name="fine-runtime-project" content="${projectId}"`,
    );
    expect(() =>
      renderRuntimeIndex('<html></html>', { base: '/', projectId, releaseId }),
    ).toThrow(/meta tag/);
  });

  it('points the favicon at the project upload copied into the release', () => {
    const faviconUrl = `/uploads/projects/${projectId}/favicon-${assetId}.png`;
    const base = `/runtime-releases/${projectId}/${releaseId}/`;
    const withDefault = TEMPLATE_HTML.replace(
      '</head>',
      '<link rel="icon" type="image/png" href="./favicon.png"></head>',
    );
    const custom = renderRuntimeIndex(withDefault, {
      base,
      projectId,
      releaseId,
      faviconUrl,
    });
    expect(custom).toContain(
      `<link rel="icon" type="image/png" href="${base}media/projects/${projectId}/favicon-${assetId}.png" />`,
    );
    expect(custom).not.toContain('favicon.png"');
    expect(
      renderRuntimeIndex(withDefault, { base, projectId, releaseId }),
    ).toContain(`href="${base}favicon.png"`);
    // Older templates without an icon link get one.
    expect(
      renderRuntimeIndex(TEMPLATE_HTML, {
        base,
        projectId,
        releaseId,
        faviconUrl,
      }),
    ).toContain(`<link rel="icon" type="image/png" href="${base}media/`);
  });

  it('keeps server paths out of error messages', () => {
    expect(storage.sanitize(`ENOENT: ${join(root, 'uploads', 'x.webp')}`)).toBe(
      'ENOENT: <uploads>/x.webp',
    );
  });
});
