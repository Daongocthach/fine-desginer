/**
 * End-to-end checks of the ScreenDocument / component library / release flow
 * against a real PostgreSQL database.
 *
 * Writes data, so it only runs when HMI_E2E=1 and DATABASE_URL points at a
 * local database. Every row it creates belongs to a throw-away project and
 * users that are deleted afterwards.
 *
 *   HMI_E2E=1 pnpm test:e2e -- hmi
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/database/prisma.service';
import { ReleaseBuildWorker } from '../src/modules/release-packages/release-build-worker.service';
import type { DocNode, ScreenDocument, TemplateComponentSource } from '../src/hmi-core';

const enabled = process.env.HMI_E2E === '1' && /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '');
const maybe = enabled ? describe : describe.skip;

const PASSWORD = 'Hmi-e2e-Passw0rd!';
const N = {
  p1: 'a0000000-0000-4000-8000-000000000001',
  p2: 'a0000000-0000-4000-8000-000000000002',
  f1: 'a0000000-0000-4000-8000-0000000000f1',
  f2: 'a0000000-0000-4000-8000-0000000000f2',
  f3: 'a0000000-0000-4000-8000-0000000000f3',
};

function pumpNode(id: string, x: number, extra: Partial<DocNode> = {}): DocNode {
  return {
    id,
    name: id,
    type: 'component',
    component: { id: 'builtin:pump', version: 1 },
    placement: { kind: 'free', x, y: 40 },
    size: { width: { mode: 'fixed', value: 120 }, height: { mode: 'fixed', value: 130 } },
    props: { label: id },
    ...extra,
  };
}

const widgetSource: TemplateComponentSource = {
  kind: 'template',
  manifest: {
    props: { on: { type: 'boolean', default: false, bindable: true }, label: { type: 'string', default: 'Fan', translatable: true } },
    styleProps: { color: { type: 'color', default: '#22c55e' } },
    events: [{ name: 'click' }],
    size: { width: 80, height: 80, minWidth: 20, minHeight: 20 },
    sampleStates: { on: { on: true } },
  },
  template:
    '<svg viewBox="0 0 10 10" fd-event="click"><defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/></radialGradient></defs><circle cx="5" cy="5" r="4" fill="url(#g)" fd-class-on="props.on"/></svg><span>{{ props.label }}</span>',
  css: '.on{stroke:var(--fd-color,#22c55e)} span{font-size:10px}',
};

maybe('HMI documents, components and releases (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = randomUUID().slice(0, 8);
  const ids = { engineer: '', viewer: '', project: '', screen: '', screen2: '', tag: '', roTag: '', datasource: '' };
  let engineerToken = '';
  let viewerToken = '';

  const http = () => request(app.getHttpServer());
  const asEngineer = (req: request.Test) => req.set('Authorization', `Bearer ${engineerToken}`);
  const asViewer = (req: request.Test) => req.set('Authorization', `Bearer ${viewerToken}`);

  async function login(username: string) {
    const origin = (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',')[0].trim();
    const res = await http().post('/api/auth/login').set('Origin', origin).send({ username, password: PASSWORD }).expect(200);
    return res.body.accessToken as string;
  }

  /** Publishes and runs the queued Runtime build (the worker is driven by the test). */
  async function publishAndBuild(body: Record<string, unknown>) {
    const res = await asEngineer(http().post(`/api/projects/${ids.project}/publish`).send(body)).expect(202);
    const worker = app.get(ReleaseBuildWorker);
    for (let id = await worker.claim(); id; id = await worker.claim()) await worker.run(id);
    return res;
  }
  async function getDocument(screenId: string) {
    const res = await asEngineer(http().get(`/api/screens/${screenId}/document`)).expect(200);
    return res.body as { document: ScreenDocument; revision: number; converted: boolean };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    ids.engineer = (await prisma.user.create({ data: { username: `hmi-eng-${suffix}`, passwordHash, role: 'ENGINEER' } })).id;
    ids.viewer = (await prisma.user.create({ data: { username: `hmi-view-${suffix}`, passwordHash, role: 'ENGINEER' } })).id;
    const project = await prisma.project.create({
      data: {
        name: `HMI e2e ${suffix}`,
        ownerId: ids.engineer,
        members: { create: [{ userId: ids.engineer, permission: 'ADMIN' }, { userId: ids.viewer, permission: 'VIEW' }] },
        languages: { create: [{ locale: 'vi', displayName: 'Tiếng Việt', isDefault: true }, { locale: 'en', displayName: 'English' }] },
      },
    });
    ids.project = project.id;
    ids.screen = (await prisma.screen.create({ data: { projectId: project.id, name: 'Main', isStartup: true, width: 1280, height: 720 } })).id;
    ids.screen2 = (await prisma.screen.create({ data: { projectId: project.id, name: 'Second', width: 1280, height: 720 } })).id;
    const datasource = await prisma.datasource.create({ data: { projectId: project.id, externalId: `hmi-e2e-${suffix}`, name: `HMI e2e ${suffix}`, type: 'OPC_UA', config: { endpointUrl: 'opc.tcp://127.0.0.1:1/none' } } });
    ids.datasource = datasource.id;
    ids.tag = (await prisma.tag.create({ data: { projectId: project.id, datasourceId: datasource.id, externalId: 'ns=1;s=Pump1.Run', name: 'Pump1.Run', address: 'ns=1;s=Pump1.Run', dataType: 'Boolean', access: 'READ_WRITE' } })).id;
    ids.roTag = (await prisma.tag.create({ data: { projectId: project.id, datasourceId: datasource.id, externalId: 'ns=1;s=Tank.Level', name: 'Tank.Level', address: 'ns=1;s=Tank.Level', dataType: 'Double', access: 'READ_WRITE' } })).id;
    engineerToken = await login(`hmi-eng-${suffix}`);
    viewerToken = await login(`hmi-view-${suffix}`);
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      if (ids.project) await prisma.project.delete({ where: { id: ids.project } }).catch(() => undefined);
      if (ids.datasource) await prisma.datasource.delete({ where: { id: ids.datasource } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { id: { in: [ids.engineer, ids.viewer].filter(Boolean) } } });
    }
    await app?.close();
  });

  let componentId = '';

  it('loads an unsaved screen as a converted empty document', async () => {
    const loaded = await getDocument(ids.screen);
    expect(loaded.converted).toBe(true);
    expect(loaded.revision).toBe(0);
    expect(loaded.document.screen).toMatchObject({ width: 1280, height: 720 });
  });

  it('saves with optimistic concurrency and refuses stale revisions', async () => {
    const { document } = await getDocument(ids.screen);
    const root = document.nodes[document.rootId];
    document.nodes[N.p1] = pumpNode(N.p1, 20, { bindings: { running: { tagId: ids.tag, mode: 'read' } } });
    document.nodes[N.p2] = pumpNode(N.p2, 200);
    root.children = [N.p1, N.p2];
    const saved = await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: 0, document }));
    expect({ status: saved.status, body: saved.status === 200 ? undefined : saved.body }).toEqual({ status: 200, body: undefined });
    expect(saved.body.revision).toBe(1);
    const stale = await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: 0, document })).expect(409);
    expect(stale.body.message).toMatchObject({ code: 'REVISION_CONFLICT', currentRevision: 1 });
    const reloaded = await getDocument(ids.screen);
    expect(reloaded.revision).toBe(1);
    expect(reloaded.document.nodes[N.p1].bindings?.running.tagId).toBe(ids.tag);
  });

  it('keeps a projection for localization (same ids, translatable props)', async () => {
    const rows = await prisma.widget.findMany({ where: { screenId: ids.screen }, include: { bindings: true } });
    expect(rows.map((row) => row.id).sort()).toEqual([N.p1, N.p2].sort());
    expect(rows.find((row) => row.id === N.p1)?.bindings).toHaveLength(1);
    const translations = await prisma.widgetTranslation.findMany({ where: { widgetId: N.p1, locale: 'vi' } });
    expect(translations.map((row) => row.property)).toContain('label');
  });

  it('rejects invalid documents and foreign references', async () => {
    const { document, revision } = await getDocument(ids.screen);
    const bad = structuredClone(document);
    bad.nodes[N.p1].bindings = { notAProp: { tagId: ids.tag, mode: 'read' } };
    const res = await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: revision, document: bad })).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/not declared/);
    const foreign = structuredClone(document);
    foreign.nodes[N.p1].component = { id: randomUUID(), version: 1 };
    await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: revision, document: foreign })).expect(400);
  });

  it('enforces project permissions', async () => {
    const { document, revision } = await getDocument(ids.screen);
    await asViewer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: revision, document })).expect(403);
    await asViewer(http().get(`/api/screens/${ids.screen}/document`)).expect(200);
    await asViewer(http().post(`/api/projects/${ids.project}/components`).send({ key: 'x-fan', name: 'X', source: widgetSource })).expect(403);
    await asViewer(http().post(`/api/projects/${ids.project}/publish`).send({})).expect(403);
  });

  it('validates new widget definitions (blocks script and external urls)', async () => {
    const evil = { ...widgetSource, template: '<script>alert(1)</script>' };
    const res = await asEngineer(http().post(`/api/projects/${ids.project}/components`).send({ key: 'evil', name: 'Evil', source: evil })).expect(400);
    expect(JSON.stringify(res.body)).toMatch(/Scripts are not allowed/);
    const external = { ...widgetSource, css: '.a{background:url(https://evil.test/x.png)}' };
    await asEngineer(http().post(`/api/projects/${ids.project}/components`).send({ key: 'evil2', name: 'Evil', source: external })).expect(400);
  });

  it('creates a widget without rebuilding the app and places several instances', async () => {
    const created = await asEngineer(http().post(`/api/projects/${ids.project}/components`).send({ key: 'cooling-fan', name: 'Cooling fan', source: widgetSource })).expect(201);
    componentId = created.body.id;
    expect(created.body.version).toBe(1);
    const { document, revision } = await getDocument(ids.screen);
    for (const [index, id] of [N.f1, N.f2, N.f3].entries()) {
      document.nodes[id] = { ...pumpNode(id, 400 + index * 100), component: { id: componentId, version: 1 }, props: { label: id } };
      document.nodes[document.rootId].children!.push(id);
    }
    await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: revision, document })).expect(200);
    const resolved = await asEngineer(http().post(`/api/projects/${ids.project}/components/resolve`).send({ refs: [{ id: componentId, version: 1 }, { id: 'builtin:pump', version: 1 }] })).expect(200);
    expect(resolved.body.records).toHaveLength(2);
    expect(resolved.body.missing).toEqual([]);
  });

  let firstRelease = '';

  it('requires published component versions to publish a release', async () => {
    const refused = await asEngineer(http().post(`/api/projects/${ids.project}/publish`).send({})).expect(400);
    expect(JSON.stringify(refused.body)).toMatch(/draft/);
    const published = await publishAndBuild({ publishDraftComponents: true });
    firstRelease = published.body.release.id;
    const version = await prisma.componentVersion.findFirstOrThrow({ where: { definitionId: componentId, version: 1 } });
    expect(version.status).toBe('PUBLISHED');
    const active = await asEngineer(http().get(`/api/projects/${ids.project}/publication`)).expect(200);
    expect(active.body.id).toBe(firstRelease);
    expect(active.body.snapshot.format).toBe(2);
    expect(Object.keys(active.body.snapshot.components)).toEqual(expect.arrayContaining([`${componentId}@1`, 'builtin:pump@1']));
    expect(active.body.snapshot.documents[ids.screen].nodes[N.f2].component).toEqual({ id: componentId, version: 1 });
  });

  it('keeps published versions immutable and edits as a new draft', async () => {
    const changed = { ...widgetSource, css: `${widgetSource.css} .x{opacity:.5}` };
    const draft = await asEngineer(http().put(`/api/projects/${ids.project}/components/${componentId}/draft`).send({ source: changed })).expect(200);
    expect(draft.body.version).toBe(2);
    const v1 = await prisma.componentVersion.findFirstOrThrow({ where: { definitionId: componentId, version: 1 } });
    expect(JSON.stringify(v1.source)).not.toContain('.x{opacity');
    await expect(prisma.componentVersion.update({ where: { id: v1.id }, data: { checksum: 'tampered' } })).rejects.toThrow();
  });

  it('does not change the running release when the draft changes; rollback works', async () => {
    const { document, revision } = await getDocument(ids.screen);
    document.nodes[N.p2].props = { label: 'changed in draft' };
    await asEngineer(http().put(`/api/screens/${ids.screen}/document`).send({ baseRevision: revision, document })).expect(200);
    const running = await asEngineer(http().get(`/api/projects/${ids.project}/publication`)).expect(200);
    expect(running.body.snapshot.documents[ids.screen].nodes[N.p2].props.label).toBe(N.p2);

    const second = await publishAndBuild({ note: 'second' });
    const now = await asEngineer(http().get(`/api/projects/${ids.project}/publication`)).expect(200);
    expect(now.body.id).toBe(second.body.release.id);
    expect(now.body.snapshot.documents[ids.screen].nodes[N.p2].props.label).toBe('changed in draft');

    await asEngineer(http().post(`/api/projects/${ids.project}/releases/${firstRelease}/activate`)).expect(200);
    const rolledBack = await asEngineer(http().get(`/api/projects/${ids.project}/publication`)).expect(200);
    expect(rolledBack.body.id).toBe(firstRelease);
    const releases = await asEngineer(http().get(`/api/projects/${ids.project}/releases`)).expect(200);
    expect(releases.body.find((release: { active: boolean }) => release.active).id).toBe(firstRelease);
  });

  it('only lets runtime write tags the active release writes', async () => {
    await prisma.project.update({ where: { id: ids.project }, data: { status: 'RUNNING' } });
    const res = await asEngineer(http().post(`/api/projects/${ids.project}/tag-values/write`).send({ tagId: ids.roTag, value: 1, consumer: 'runtime' })).expect(403);
    expect(JSON.stringify(res.body)).toMatch(/do not write this tag/);
    await prisma.project.update({ where: { id: ids.project }, data: { status: 'STOPPED' } });
  });

  it('legacy editor saves also rewrite the screen document; direct widget writes answer 410', async () => {
    const widgetId = 'b0000000-0000-4000-8000-000000000001';
    await asEngineer(
      http()
        .put(`/api/screens/${ids.screen2}/design`)
        .send({ widgets: [{ id: widgetId, name: 'Legacy text', type: 'TEXT', position: { x: 10, y: 20, width: 100, height: 30, rotation: 0, zIndex: 0 }, config: { text: 'Hi' } }] }),
    ).expect(200);
    const first = await getDocument(ids.screen2);
    expect(first.converted).toBe(false);
    expect(first.document.nodes[widgetId]).toMatchObject({ component: { id: 'builtin:legacy.TEXT', version: 1 }, props: { text: 'Hi' }, placement: { kind: 'free', x: 10, y: 20 } });
    await asEngineer(http().put(`/api/screens/${ids.screen2}/design`).send({ widgets: [] })).expect(200);
    const second = await getDocument(ids.screen2);
    expect(second.revision).toBe(first.revision + 1);
    expect(second.document.rootId).toBe(first.document.rootId);
    expect(second.document.nodes[widgetId]).toBeUndefined();
    await asEngineer(http().post('/api/widgets').send({})).expect(410);
  });

  it('paginates tag search', async () => {
    const res = await asEngineer(http().get(`/api/projects/${ids.project}/tags/search`).query({ search: 'pump', pageSize: 1 })).expect(200);
    expect(res.body).toMatchObject({ total: 1, page: 1, pageSize: 1 });
    expect(res.body.items[0].id).toBe(ids.tag);
  });
});
