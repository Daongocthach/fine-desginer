/**
 * End-to-end checks of release builds, runtime serving, export and import
 * against a real PostgreSQL database.
 *
 * Writes data, so it only runs when RELEASE_E2E=1 and DATABASE_URL points at
 * a local database whose name ends with `_test`. Files go to a temporary
 * folder (test/e2e-env.ts). The build worker is driven by the test.
 *
 *   RELEASE_E2E=1 DATABASE_URL=postgresql://.../fine_designer_release_test pnpm test:e2e -- releases
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import * as request from 'supertest';
import * as yauzl from 'yauzl';
import { ZipFile } from 'yazl';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { sharp } from '../src/common/utils/sharp';
import { PrismaService } from '../src/database/prisma.service';
import { ReleaseBuildWorker } from '../src/modules/release-packages/release-build-worker.service';
import { RuntimeSiteService } from '../src/modules/release-packages/runtime-site.service';

// Folders and worker settings come from test/e2e-env.ts.
const fixtures = { root: process.env.FINE_E2E_RELEASE_ROOT ?? '', template: process.env.FINE_E2E_RUNTIME_TEMPLATE ?? '' };

const enabled =
  process.env.RELEASE_E2E === '1' && /@(localhost|127\.0\.0\.1)[:/][^?]*_test(\?|$)/.test(process.env.DATABASE_URL ?? '');
const maybe = enabled ? describe : describe.skip;
const PASSWORD = 'Release-e2e-Passw0rd!';
const NODE = 'c0000000-0000-4000-8000-000000000001';
const IMAGE = 'c0000000-0000-4000-8000-000000000002';

function readZip(buffer: Buffer): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error);
      const files = new Map<string, Buffer>();
      zip.on('entry', (entry: yauzl.Entry) => {
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) return reject(streamError);
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => {
            files.set(entry.fileName, Buffer.concat(chunks));
            zip.readEntry();
          });
        });
      });
      zip.on('end', () => resolve(files));
      zip.readEntry();
    });
  });
}

function writeZip(files: Map<string, Buffer>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [name, content] of files) zip.addBuffer(content, name);
  zip.end();
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

const binary = (res: request.Response, callback: (error: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

maybe('Release builds, runtime serving, export and import (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let worker: ReleaseBuildWorker;
  const suffix = randomUUID().slice(0, 8);
  const ids = { admin: '', viewer: '', guest: '', project: '', screen: '', datasource: '', tag: '', asset: '', imported: '' };
  const tokens = { admin: '', viewer: '', guest: '' };
  const releases: string[] = [];
  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof tokens, req: request.Test) => req.set('Authorization', `Bearer ${tokens[who]}`);

  const origin = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',')[0].trim();
  async function login(username: string) {
    const res = await http().post('/api/auth/login').set('Origin', origin).send({ username, password: PASSWORD }).expect(200);
    return res.body.accessToken as string;
  }
  /** Runtime token of a new OPERATOR account of the project (designer tokens do not open the runtime). */
  async function runtimeToken(projectId = ids.project) {
    const roles = (await as('admin', http().get(`/api/projects/${projectId}/runtime/roles`)).expect(200)).body as Array<{ id: string; code: string }>;
    const employeeCode = `OP-${suffix}`;
    await as('admin', http().post(`/api/projects/${projectId}/runtime/users`).send({ employeeCode, password: PASSWORD, roleId: roles.find((role) => role.code === 'OPERATOR')!.id })).expect(201);
    const res = await http().post(`/api/runtime/${projectId}/auth/login`).set('Origin', origin).send({ employeeCode, password: PASSWORD }).expect(200);
    return res.body.accessToken as string;
  }
  /** Runs queued builds like the worker does (claim + run), in order. */
  async function drain() {
    for (let id = await worker.claim(); id; id = await worker.claim()) await worker.run(id);
  }
  async function release(projectId: string, releaseId: string) {
    return (await as('admin', http().get(`/api/projects/${projectId}/releases/${releaseId}`)).expect(200)).body;
  }
  async function publish(projectId = ids.project) {
    const res = await as('admin', http().post(`/api/projects/${projectId}/publish`).send({})).expect(202);
    expect(res.body.release).toMatchObject({ status: 'QUEUED', active: false });
    return res.body.release.id as string;
  }
  async function activeId(projectId = ids.project) {
    return (await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { activePublicationId: true } })).activePublicationId;
  }
  async function saveLabel(label: string) {
    const current = (await as('admin', http().get(`/api/screens/${ids.screen}/document`)).expect(200)).body;
    current.document.nodes[NODE].props = { ...current.document.nodes[NODE].props, label };
    await as('admin', http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: current.revision, document: current.document })).expect(200);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(app.get(RuntimeSiteService).router());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    worker = app.get(ReleaseBuildWorker);
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    ids.admin = (await prisma.user.create({ data: { username: `rel-admin-${suffix}`, passwordHash, role: 'ADMIN' } })).id;
    ids.viewer = (await prisma.user.create({ data: { username: `rel-view-${suffix}`, passwordHash, role: 'ENGINEER' } })).id;
    ids.guest = (await prisma.user.create({ data: { username: `rel-guest-${suffix}`, passwordHash, role: 'VIEWER' } })).id;
    tokens.admin = await login(`rel-admin-${suffix}`);
    tokens.viewer = await login(`rel-view-${suffix}`);
    tokens.guest = await login(`rel-guest-${suffix}`);

    const project = await as('admin', http().post('/api/projects').send({ name: `Release e2e ${suffix}`, screenWidth: 640, screenHeight: 480 })).expect(201);
    ids.project = project.body.id;
    ids.screen = project.body.defaultScreenId;
    await prisma.projectMember.create({ data: { projectId: ids.project, userId: ids.viewer, permission: 'VIEW' } });
    ids.datasource = (
      await prisma.datasource.create({
        data: { projectId: ids.project, externalId: `rel-e2e-${suffix}`, name: `Release e2e PLC ${suffix}`, type: 'OPC_UA', config: { endpointUrl: 'opc.tcp://127.0.0.1:1/none', password: 'secret-pw-e2e' } },
      })
    ).id;
    ids.tag = (
      await prisma.tag.create({
        data: { projectId: ids.project, datasourceId: ids.datasource, externalId: 'ns=1;s=Motor.Run', name: 'Motor.Run', address: 'ns=1;s=Motor.Run', dataType: 'Boolean', access: 'READ_WRITE' },
      })
    ).id;
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ff0000' } }).png().toBuffer();
    ids.asset = (await as('admin', http().post(`/api/projects/${ids.project}/assets`).attach('image', png, 'logo.png')).expect(201)).body.id;

    const current = (await as('admin', http().get(`/api/screens/${ids.screen}/document`)).expect(200)).body;
    const document = current.document;
    document.nodes[NODE] = {
      id: NODE,
      name: 'Motor',
      type: 'component',
      component: { id: 'builtin:pump', version: 1 },
      placement: { kind: 'free', x: 10, y: 10 },
      size: { width: { mode: 'fixed', value: 120 }, height: { mode: 'fixed', value: 120 } },
      props: { label: 'Motor 1' },
      bindings: { running: { tagId: ids.tag, mode: 'read' } },
      actions: [{ id: 'w1', event: 'click', type: 'writeTag', target: ids.tag, config: { mode: 'toggle' } }],
    };
    document.nodes[IMAGE] = {
      id: IMAGE,
      name: 'Logo',
      type: 'component',
      component: { id: 'builtin:image', version: 1 },
      placement: { kind: 'free', x: 200, y: 10 },
      size: { width: { mode: 'fixed', value: 60 }, height: { mode: 'fixed', value: 60 } },
      props: { src: `asset:${ids.asset}` },
    };
    document.nodes[document.rootId].children = [...(document.nodes[document.rootId].children ?? []), NODE, IMAGE];
    await as('admin', http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: current.revision, document })).expect(200);
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      const owned = await prisma.project.findMany({ where: { ownerId: { in: [ids.admin, ids.viewer, ids.guest].filter(Boolean) } }, select: { id: true } });
      for (const projectId of new Set([ids.project, ids.imported, ...owned.map((project) => project.id)].filter(Boolean))) {
        await prisma.project.delete({ where: { id: projectId } }).catch(() => undefined);
        await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "proj_${projectId.replace(/-/g, '')}" CASCADE`);
      }
      if (ids.datasource) await prisma.datasource.delete({ where: { id: ids.datasource } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { id: { in: [ids.admin, ids.viewer, ids.guest].filter(Boolean) } } });
    }
    await app?.close();
  });

  it('serves the shared template before the first release is built', async () => {
    const res = await http().get(`/runtime/${ids.project}`).expect(200);
    expect(res.headers['x-fine-release']).toBe('none');
    expect(res.text).toContain('src="/runtime-template/assets/runtime-e2e.js"');
    await http().get('/runtime-template/assets/runtime-e2e.js').expect(200);
  });

  it('publishes as a queued build and activates only when READY; the project stays STOPPED', async () => {
    const first = await publish();
    releases.push(first);
    // Queued: not served yet.
    expect(await activeId()).toBeNull();
    await as('admin', http().get(`/api/projects/${ids.project}/publication`)).expect(400);
    await drain();
    const built = await release(ids.project, first);
    expect(built).toMatchObject({ status: 'READY', active: true, exportable: true, runtimeVersion: '0.0.0-e2e+e2e' });
    const project = await prisma.project.findUniqueOrThrow({ where: { id: ids.project } });
    expect(project.status).toBe('STOPPED');
    expect(project.activePublicationId).toBe(first);
    expect(project.publishedAt).not.toBeNull();
  });

  it('serves the active release at the stable URL, screen routes included, with release-scoped static files', async () => {
    const [releaseId] = releases;
    const base = `/runtime-releases/${ids.project}/${releaseId}/`;
    for (const path of [`/runtime/${ids.project}`, `/runtime/${ids.project}/${ids.screen}`]) {
      const res = await http().get(path).expect(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-fine-release']).toBe(releaseId);
      expect(res.text).toContain(`<meta name="fine-runtime-release" content="${releaseId}"`);
      expect(res.text).toContain(`src="${base}assets/runtime-e2e.js"`);
    }
    const asset = await http().get(`${base}assets/runtime-e2e.js`).expect(200);
    expect(asset.headers['cache-control']).toContain('immutable');
    const config = (await http().get(`${base}runtime-config.json`).expect(200)).body;
    expect(config.releaseId).toBe(releaseId);
    const media = config.assets[`asset:${ids.asset}`] as string;
    await http().get(`${base}media/${media.slice('/uploads/'.length)}`).expect(200);
    // Only dist/ is reachable; no traversal, no other releases' internals.
    await http().get(`${base}../manifest.json`).expect(404);
    await http().get(`${base}%2e%2e/manifest.json`).expect(404);
    await http().get(`/runtime-releases/${ids.project}/${randomUUID()}/index.html`).expect(404);
    await http().get('/runtime/not-a-uuid').expect(404);
  });

  it('keeps the running release when a build fails, with a sanitized error', async () => {
    const info = join(fixtures.template, 'runtime-build.json');
    renameSync(info, `${info}.off`);
    try {
      await saveLabel('Broken build');
      const failed = await publish();
      await drain();
      const row = await release(ids.project, failed);
      expect(row.status).toBe('FAILED');
      expect(row.buildError).toMatch(/Runtime template is not built/);
      expect(row.buildError).not.toContain(fixtures.root);
      expect(await activeId()).toBe(releases[0]);
      expect((await http().get(`/runtime/${ids.project}`).expect(200)).headers['x-fine-release']).toBe(releases[0]);
      expect(existsSync(join(fixtures.root, 'releases', ids.project, failed))).toBe(false);
    } finally {
      renameSync(`${info}.off`, info);
    }
  });

  it('lets the newest of concurrent publishes win; older jobs never overwrite it', async () => {
    await saveLabel('Concurrent A');
    const older = await publish();
    await saveLabel('Concurrent B');
    const newer = await publish();
    await drain();
    expect(await release(ids.project, older)).toMatchObject({ status: 'READY', active: false });
    expect(await release(ids.project, newer)).toMatchObject({ status: 'READY', active: true });
    releases.push(older, newer);
  });

  it('rolls back to a READY release; a pending build does not undo the rollback', async () => {
    await saveLabel('Pending during rollback');
    const pending = await publish();
    await as('admin', http().post(`/api/projects/${ids.project}/releases/${releases[0]}/activate`)).expect(200);
    await drain();
    expect(await release(ids.project, pending)).toMatchObject({ status: 'READY', active: false });
    expect(await activeId()).toBe(releases[0]);
    // A FAILED release cannot be activated.
    const failed = await prisma.projectPublication.findFirstOrThrow({ where: { projectId: ids.project, status: 'FAILED' } });
    await as('admin', http().post(`/api/projects/${ids.project}/releases/${failed.id}/activate`)).expect(409);
    await as('viewer', http().post(`/api/projects/${ids.project}/releases/${releases[0]}/activate`)).expect(403);
  });

  it('recovers builds interrupted by a restart: retried, then FAILED after the last attempt', async () => {
    await saveLabel('Interrupted');
    const interrupted = await publish();
    expect(await worker.claim()).toBe(interrupted);
    // The server "dies": the lease is never renewed.
    await prisma.projectPublication.update({ where: { id: interrupted }, data: { buildLeaseUntil: new Date(Date.now() - 1000), buildWorker: 'dead' } });
    await worker.recover();
    expect((await release(ids.project, interrupted)).status).toBe('QUEUED');
    expect(await worker.claim()).toBe(interrupted);
    await prisma.projectPublication.update({ where: { id: interrupted }, data: { buildLeaseUntil: new Date(Date.now() - 1000), buildWorker: 'dead' } });
    await worker.recover();
    const row = await release(ids.project, interrupted);
    expect(row.status).toBe('FAILED');
    expect(row.buildError).toMatch(/interrupted/);
    expect(await activeId()).toBe(releases[0]);
  });

  it('tells clients of an older release to reload and refuses their tag writes', async () => {
    const outdated = releases[releases.length - 1];
    const token = await runtimeToken();
    const asRuntime = (req: request.Test) => req.set('Authorization', `Bearer ${token}`);
    // Designer accounts do not open the runtime.
    await as('admin', http().get(`/api/runtime/${ids.project}/publication`)).expect(401);
    const res = await asRuntime(http().get(`/api/runtime/${ids.project}/publication`).query({ releaseId: outdated })).expect(409);
    expect(res.body.message).toMatchObject({ code: 'RELEASE_OUTDATED', activeReleaseId: releases[0] });
    const ok = await asRuntime(http().get(`/api/runtime/${ids.project}/publication`).query({ releaseId: releases[0] })).expect(200);
    expect(ok.body.id).toBe(releases[0]);
    expect(ok.body.packageData).toBeUndefined();
    expect(ok.body.snapshot.runtimeAccess).toBeUndefined();
    const write = await asRuntime(http().post(`/api/runtime/${ids.project}/tag-values/write`).send({ tagId: ids.tag, value: true, releaseId: outdated })).expect(409);
    expect(write.body.message).toMatchObject({ code: 'RELEASE_OUTDATED' });
  });

  let exported: Buffer;
  it('exports a READY release as a package, ADMIN only, without secrets', async () => {
    const [releaseId] = releases;
    await as('viewer', http().get(`/api/projects/${ids.project}/releases/${releaseId}/export`)).expect(403);
    const failed = await prisma.projectPublication.findFirstOrThrow({ where: { projectId: ids.project, status: 'FAILED' } });
    await as('admin', http().get(`/api/projects/${ids.project}/releases/${failed.id}/export`)).expect(409);
    const res = await as('admin', http().get(`/api/projects/${ids.project}/releases/${releaseId}/export`).buffer(true).parse(binary)).expect(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename=".*-1\.0\.0\.zip"/);
    exported = res.body as Buffer;
    const files = await readZip(exported);
    expect([...files.keys()]).toEqual(expect.arrayContaining(['manifest.json', 'dist/index.html', 'project/documents.json', 'project/tags.json']));
    const text = [...files.values()].map((content) => content.toString('latin1')).join('\n');
    expect(text).not.toContain('secret-pw-e2e');
    expect(text).not.toContain('passwordHash');
    const documents = JSON.parse(files.get('project/documents.json')!.toString());
    // The release content, not the later drafts.
    expect(documents[ids.screen].nodes[NODE].props.label).toBe('Motor 1');
    // The release folder is unchanged by the export.
    expect(readdirSync(join(fixtures.root, 'releases', ids.project, releaseId)).sort()).toEqual(['dist', 'manifest.json', 'project']);
  });

  it('refuses damaged, unsupported or unauthorized imports', async () => {
    await as('guest', http().post('/api/project-imports').attach('file', exported, 'package.zip')).expect(403);
    const files = await readZip(exported);
    const tampered = new Map(files);
    tampered.set('project/project.json', Buffer.from(files.get('project/project.json')!.toString().replace('"name"', '"name" ')));
    const damaged = await as('admin', http().post('/api/project-imports').attach('file', await writeZip(tampered), 'package.zip')).expect(400);
    expect(damaged.body.message).toMatchObject({ code: 'PACKAGE_CHECKSUM' });
    const future = new Map(files);
    future.set('manifest.json', Buffer.from(JSON.stringify({ ...JSON.parse(files.get('manifest.json')!.toString()), packageFormat: 99 })));
    const unsupported = await as('admin', http().post('/api/project-imports').attach('file', await writeZip(future), 'package.zip')).expect(422);
    expect(unsupported.body.message).toMatchObject({ code: 'PACKAGE_UNSUPPORTED_VERSION' });
    await as('admin', http().post('/api/project-imports').attach('file', Buffer.from('not a zip'), 'package.zip')).expect(400);
    // Nothing is left in the work folder after refused uploads.
    expect(readdirSync(join(fixtures.root, 'work', 'imports'))).toEqual([]);
    expect(readdirSync(join(fixtures.root, 'work', 'incoming'))).toEqual([]);
  });

  it('rolls back a failed import completely (no project, no files)', async () => {
    const preview = (await as('admin', http().post('/api/project-imports').attach('file', exported, 'package.zip')).expect(200)).body;
    const before = readdirSync(join(fixtures.root, 'uploads', 'projects')).sort();
    const existingCode = (await prisma.project.findUniqueOrThrow({ where: { id: ids.project } })).code;
    const mappings = preview.datasources.map((datasource: { id: string }) => ({ sourceId: datasource.id, createConnection: true }));
    await as('admin', http().post(`/api/project-imports/${preview.importId}/commit`).send({ name: `Failed import ${suffix}`, code: existingCode, datasourceMappings: mappings })).expect(409);
    expect(await prisma.project.count({ where: { name: `Failed import ${suffix}` } })).toBe(0);
    expect(readdirSync(join(fixtures.root, 'uploads', 'projects')).sort()).toEqual(before);
    // Missing mapping is refused before anything is written.
    await as('admin', http().post(`/api/project-imports/${preview.importId}/commit`).send({ name: 'x', datasourceMappings: [] })).expect(400);
    // A connection of another project can never be reused by the imported project.
    const reuse = await as('admin', http().post(`/api/project-imports/${preview.importId}/commit`).send({
      name: 'x',
      datasourceMappings: preview.datasources.map((datasource: { id: string }) => ({ sourceId: datasource.id, targetId: ids.datasource, createConnection: true })),
    })).expect(400);
    expect(reuse.body.message).toMatchObject({ code: 'IMPORT_MAPPING_INVALID' });
    await as('viewer', http().post(`/api/project-imports/${preview.importId}/commit`).send({ name: 'x', datasourceMappings: mappings })).expect(404);
    await as('admin', http().delete(`/api/project-imports/${preview.importId}`)).expect(200);
  });

  it('imports a package as a new, stopped, unpublished project with remapped references', async () => {
    const preview = (await as('admin', http().post('/api/project-imports').attach('file', exported, 'package.zip')).expect(200)).body;
    expect(preview.package.release.version).toBe('1.0.0');
    expect(preview.datasources).toEqual([expect.objectContaining({ id: ids.datasource, tagCount: 1 })]);
    expect(preview).not.toHaveProperty('targets');
    const result = (
      await as('viewer', http().post('/api/project-imports').attach('file', exported, 'package.zip')).expect(200)
    ).body;
    await as('viewer', http().delete(`/api/project-imports/${result.importId}`)).expect(200);

    const committed = await as('admin', http().post(`/api/project-imports/${preview.importId}/commit`).send({
      name: `Imported ${suffix}`,
      datasourceMappings: [{ sourceId: ids.datasource, createConnection: true }],
    })).expect(201);
    ids.imported = committed.body.project.id;
    expect(committed.body.warnings.map((warning: { code: string }) => warning.code)).not.toContain('DATASOURCE_UNMAPPED');

    const project = await prisma.project.findUniqueOrThrow({
      where: { id: ids.imported },
      include: { screens: { include: { document: true } }, tags: true, assets: true, members: true, publications: true },
    });
    expect(project).toMatchObject({ status: 'STOPPED', activePublicationId: null, runtimeAuthMode: 'PROJECT', runtimeAllowRegister: false, ownerId: ids.admin });
    expect(project.publications).toHaveLength(0);
    // Its own runtime schema, without accounts (runtime accounts are never imported).
    const accounts = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(`SELECT count(*) AS count FROM "proj_${project.id.replace(/-/g, '')}"."users"`);
    expect(Number(accounts[0].count)).toBe(0);
    expect(project.members).toEqual([expect.objectContaining({ userId: ids.admin, permission: 'ADMIN' })]);
    const [screen] = project.screens;
    expect(screen.id).not.toBe(ids.screen);
    expect(screen.isStartup).toBe(true);
    const nodes = (screen.document!.document as { nodes: Record<string, { name: string; bindings?: { running?: { tagId: string } }; actions?: Array<{ target?: string }>; props?: { src?: string } }> }).nodes;
    expect(nodes[NODE]).toBeUndefined();
    const motor = Object.values(nodes).find((node) => node.name === 'Motor')!;
    const logo = Object.values(nodes).find((node) => node.name === 'Logo')!;
    const [tag] = project.tags;
    expect(tag.id).not.toBe(ids.tag);
    // The connection is created in the imported project, never shared with the source.
    expect(tag.datasourceId).not.toBe(ids.datasource);
    expect(await prisma.datasource.findUniqueOrThrow({ where: { id: tag.datasourceId } })).toMatchObject({ projectId: ids.imported, config: {} });
    expect(motor.bindings?.running?.tagId).toBe(tag.id);
    expect(motor.actions?.[0].target).toBe(tag.id);
    const [asset] = project.assets;
    expect(asset.id).not.toBe(ids.asset);
    expect(logo.props?.src).toBe(`asset:${asset.id}`);
    expect(asset.url).toBe(`/uploads/projects/${ids.imported}/assets/${asset.id}.webp`);
    expect(existsSync(join(fixtures.root, 'uploads', 'projects', ids.imported, 'assets', `${asset.id}.webp`))).toBe(true);
    const translations = await prisma.widgetTranslation.findMany({ where: { projectId: ids.imported } });
    expect(translations.some((row) => row.value === 'Motor 1')).toBe(true);

    // It is built again with this system's Runtime when published.
    const releaseId = await publish(ids.imported);
    await drain();
    expect(await release(ids.imported, releaseId)).toMatchObject({ status: 'READY', active: true });
  });
});
