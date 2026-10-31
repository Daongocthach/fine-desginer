import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ZipFile } from 'yazl';
import { isSafeEntryName, readPackageZip } from './package-zip';
import { PACKAGE_FORMAT, PACKAGE_KIND } from './package.types';

interface Entry {
  name: string;
  content: Buffer | string;
  mode?: number;
}

function zip(entries: Entry[]): Promise<Buffer> {
  const file = new ZipFile();
  for (const entry of entries)
    file.addBuffer(
      Buffer.from(entry.content),
      entry.name,
      entry.mode ? { mode: entry.mode } : {},
    );
  file.end();
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    file.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    file.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
    file.outputStream.on('error', reject);
  });
}

const sha = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');

function manifest(files: Entry[], overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    kind: PACKAGE_KIND,
    packageFormat: PACKAGE_FORMAT,
    builtAt: new Date().toISOString(),
    release: {
      id: 'r',
      sequence: 1,
      version: '1.0.0',
      format: 2,
      note: null,
      createdAt: new Date().toISOString(),
    },
    runtime: { name: 'fine-runtime', version: '1', buildId: 'x' },
    project: {
      id: 'p',
      name: 'P',
      code: 'P',
      screenWidth: 1,
      screenHeight: 1,
      screenCount: 1,
    },
    files: files.map((file) => ({
      path: file.name,
      size: Buffer.byteLength(file.content),
      sha256: sha(file.content),
    })),
    ...overrides,
  });
}

const limits = { maxFiles: 100 };

describe('readPackageZip', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'fine-zip-'));
  });
  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  let reads = 0;
  async function read(buffer: Buffer, custom = limits) {
    reads += 1;
    const path = join(folder, `package-${reads}.zip`);
    await writeFile(path, buffer);
    return readPackageZip(path, join(folder, `files-${reads}`), custom);
  }
  const files: Entry[] = [
    { name: 'dist/index.html', content: '<html></html>' },
    { name: 'project/project.json', content: '{"name":"P"}' },
    { name: 'project/assets/a.webp', content: Buffer.from([1, 2, 3, 4]) },
  ];

  it('reads a valid package: JSON in memory, binaries extracted, dist only hashed', async () => {
    const result = await read(
      await zip([
        { name: 'manifest.json', content: manifest(files) },
        ...files,
      ]),
    );
    expect(result.manifest.packageFormat).toBe(PACKAGE_FORMAT);
    expect(result.json.get('project/project.json')?.toString()).toBe(
      '{"name":"P"}',
    );
    expect([...result.files.keys()]).toEqual(['project/assets/a.webp']);
    // Nothing from dist/ is written to disk.
    expect(await readdir(join(folder, `files-${reads}`))).toHaveLength(1);
  });

  it('refuses an unsupported package format with a clear error', async () => {
    await expect(
      read(
        await zip([
          {
            name: 'manifest.json',
            content: manifest(files, { packageFormat: 99 }),
          },
          ...files,
        ]),
      ),
    ).rejects.toMatchObject({
      response: { code: 'PACKAGE_UNSUPPORTED_VERSION' },
    });
  });

  it('refuses checksum mismatches, unlisted and missing files', async () => {
    const tampered = files.map((file) =>
      file.name === 'dist/index.html'
        ? { ...file, content: '<html>x</html>' }
        : file,
    );
    await expect(
      read(
        await zip([
          { name: 'manifest.json', content: manifest(files) },
          ...tampered,
        ]),
      ),
    ).rejects.toMatchObject({ response: { code: 'PACKAGE_CHECKSUM' } });
    await expect(
      read(
        await zip([
          { name: 'manifest.json', content: manifest(files) },
          ...files,
          { name: 'project/extra.json', content: '{}' },
        ]),
      ),
    ).rejects.toMatchObject({ response: { code: 'PACKAGE_CHECKSUM' } });
    await expect(
      read(
        await zip([
          { name: 'manifest.json', content: manifest(files) },
          ...files.slice(1),
        ]),
      ),
    ).rejects.toMatchObject({
      response: { code: 'PACKAGE_CHECKSUM' },
    });
  });

  it('refuses a ZIP without manifest', async () => {
    await expect(read(await zip(files))).rejects.toMatchObject({
      response: { code: 'PACKAGE_INVALID' },
    });
  });

  it('refuses path traversal and absolute paths', async () => {
    // yazl refuses unsafe names, so a same-length safe name is patched in the archive bytes.
    const archive = await zip([
      { name: 'manifest.json', content: manifest(files) },
      { name: 'dist/aa/evil.js', content: 'x' },
    ]);
    const patched = Buffer.from(
      archive
        .toString('latin1')
        .split('dist/aa/evil.js')
        .join('dist/../evil.js'),
      'latin1',
    );
    await expect(read(patched)).rejects.toBeDefined();
    const absolute = Buffer.from(
      archive
        .toString('latin1')
        .split('dist/aa/evil.js')
        .join('/etc/aa/evil.j'.padEnd(15, 's')),
      'latin1',
    );
    await expect(read(absolute)).rejects.toBeDefined();
    expect(isSafeEntryName('dist/../evil.js')).toBe(false);
    expect(isSafeEntryName('/etc/passwd')).toBe(false);
    expect(isSafeEntryName('project/.hidden')).toBe(false);
    expect(isSafeEntryName('other/file')).toBe(false);
    expect(isSafeEntryName('dist\\evil.js')).toBe(false);
  });

  it('refuses symbolic links', async () => {
    const link = { name: 'dist/link', content: '/etc/passwd', mode: 0o120777 };
    await expect(
      read(
        await zip([{ name: 'manifest.json', content: manifest([link]) }, link]),
      ),
    ).rejects.toMatchObject({
      response: { code: 'PACKAGE_UNSAFE_PATH' },
    });
  });

  it('enforces the file count and compression ratio limits', async () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      name: `dist/f${index}.js`,
      content: 'x',
    }));
    await expect(
      read(
        await zip([
          { name: 'manifest.json', content: manifest(many) },
          ...many,
        ]),
        { ...limits, maxFiles: 3 },
      ),
    ).rejects.toMatchObject({
      response: { code: 'PACKAGE_TOO_MANY_FILES' },
    });
    const bomb = {
      name: 'dist/bomb.js',
      content: Buffer.alloc(5 * 1024 * 1024, 0),
    };
    await expect(
      read(
        await zip([{ name: 'manifest.json', content: manifest([bomb]) }, bomb]),
      ),
    ).rejects.toMatchObject({
      response: { code: 'PACKAGE_UNSAFE_PATH' },
    });
  });
});
