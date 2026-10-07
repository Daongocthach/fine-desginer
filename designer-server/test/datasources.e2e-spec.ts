/**
 * Project isolation of communication connections (datasources) against a real
 * PostgreSQL database: a connection of one project is invisible and unusable
 * from any other project.
 *
 * Writes data, so it only runs when DATASOURCES_E2E=1 and DATABASE_URL points
 * at a local database. Every row it creates belongs to throw-away projects and
 * users that are deleted afterwards.
 *
 *   DATASOURCES_E2E=1 pnpm test:e2e -- datasources
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/database/prisma.service';

const enabled =
  process.env.DATASOURCES_E2E === '1' &&
  /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '');
const maybe = enabled ? describe : describe.skip;

const PASSWORD = 'Ds-e2e-Passw0rd!';

maybe('Project-scoped connections (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = randomUUID().slice(0, 8);
  const ids = {
    admin: '',
    editorA: '',
    viewerA: '',
    editorB: '',
    projectA: '',
    projectB: '',
    dsA: '',
    dsB: '',
  };
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: string, req: request.Test) =>
    req.set('Authorization', `Bearer ${tokens[who]}`);
  const base = (projectId: string) => `/api/projects/${projectId}/datasources`;
  const opcUa = (name: string, port: number) => ({
    externalId: `ds-e2e-${name}`,
    name,
    type: 'OPC_UA',
    config: { endpoint: `opc.tcp://127.0.0.1:${port}/none` },
  });

  async function login(username: string) {
    const origin = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')[0]
      .trim();
    const res = await http()
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({ username, password: PASSWORD })
      .expect(200);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    const user = async (name: string, role: 'ADMIN' | 'ENGINEER') =>
      (
        await prisma.user.create({
          data: { username: `ds-${name}-${suffix}`, passwordHash, role },
        })
      ).id;
    ids.admin = await user('admin', 'ADMIN');
    ids.editorA = await user('edita', 'ENGINEER');
    ids.viewerA = await user('viewa', 'ENGINEER');
    ids.editorB = await user('editb', 'ENGINEER');
    const project = async (name: string, members: [string, string][]) =>
      (
        await prisma.project.create({
          data: {
            name: `DS e2e ${name} ${suffix}`,
            ownerId: ids.admin,
            members: {
              create: members.map(([userId, permission]) => ({
                userId,
                permission,
              })),
            },
          },
        })
      ).id;
    ids.projectA = await project('A', [
      [ids.editorA, 'EDIT'],
      [ids.viewerA, 'VIEW'],
    ]);
    ids.projectB = await project('B', [[ids.editorB, 'EDIT']]);
    for (const name of ['admin', 'edita', 'viewa', 'editb'])
      tokens[name] = await login(`ds-${name}-${suffix}`);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.project.deleteMany({
        where: { id: { in: [ids.projectA, ids.projectB].filter(Boolean) } },
      });
      await prisma.user.deleteMany({
        where: { username: { endsWith: `-${suffix}` } },
      });
    }
    await app?.close();
  });

  it('creates connections in the route project; the same name is allowed in another project', async () => {
    ids.dsA = (
      await as(
        'edita',
        http().post(base(ids.projectA)).send(opcUa('OPC 1', 4801)),
      ).expect(201)
    ).body.id;
    ids.dsB = (
      await as(
        'editb',
        http().post(base(ids.projectB)).send(opcUa('OPC 1', 4801)),
      ).expect(201)
    ).body.id;
    // Same name in the same project.
    await as(
      'edita',
      http().post(base(ids.projectA)).send(opcUa('opc 1', 4802)),
    ).expect(409);
    // The owner can never come from the body.
    await as(
      'edita',
      http()
        .post(base(ids.projectA))
        .send({ ...opcUa('OPC 9', 4809), projectId: ids.projectB }),
    ).expect(400);
    const rows = await prisma.datasource.findMany({
      where: { id: { in: [ids.dsA, ids.dsB] } },
      select: { id: true, projectId: true },
    });
    expect(Object.fromEntries(rows.map((row) => [row.id, row.projectId]))).toEqual({
      [ids.dsA]: ids.projectA,
      [ids.dsB]: ids.projectB,
    });
  });

  it('lists only the project own connections', async () => {
    for (const who of ['edita', 'admin']) {
      const list = (
        await as(who, http().get(base(ids.projectA))).expect(200)
      ).body as Array<{ id: string; projectId: string }>;
      expect(list.map((row) => row.id)).toEqual([ids.dsA]);
      expect(list[0].projectId).toBe(ids.projectA);
    }
    const listB = (await as('editb', http().get(base(ids.projectB))).expect(200))
      .body as Array<{ id: string }>;
    expect(listB.map((row) => row.id)).toEqual([ids.dsB]);
  });

  it('answers 404 for a connection of another project on every route, even for ADMIN', async () => {
    for (const who of ['edita', 'admin']) {
      const url = `${base(ids.projectA)}/${ids.dsB}`;
      await as(who, http().get(url)).expect(404);
      await as(who, http().get(`${url}/usage`)).expect(404);
      await as(who, http().patch(url).send({ name: 'Stolen' })).expect(404);
      await as(who, http().delete(`${url}?force=true`)).expect(404);
      await as(who, http().post(`${url}/test-connection`)).expect(404);
      await as(who, http().get(`${url}/browse`)).expect(404);
      await as(
        who,
        http().post(`${url}/read`).send({ nodeIds: ['ns=1;s=A'] }),
      ).expect(404);
    }
    expect(
      await prisma.datasource.findUniqueOrThrow({ where: { id: ids.dsB } }),
    ).toMatchObject({ name: 'OPC 1', projectId: ids.projectB });
  });

  it('refuses non-members and read-only members', async () => {
    await as('editb', http().get(base(ids.projectA))).expect(403);
    await as('editb', http().get(`${base(ids.projectA)}/${ids.dsA}`)).expect(403);
    await as('viewa', http().get(base(ids.projectA))).expect(200);
    await as(
      'viewa',
      http().post(base(ids.projectA)).send(opcUa('OPC 3', 4803)),
    ).expect(403);
    await as(
      'viewa',
      http().patch(`${base(ids.projectA)}/${ids.dsA}`).send({ name: 'X' }),
    ).expect(403);
    await as('viewa', http().delete(`${base(ids.projectA)}/${ids.dsA}`)).expect(
      403,
    );
  });

  it('no longer serves a global connection list', async () => {
    await as('admin', http().get('/api/datasources')).expect(404);
  });

  it('refuses tags on a connection of another project', async () => {
    await as(
      'edita',
      http().post('/api/tags').send({
        projectId: ids.projectA,
        datasourceId: ids.dsB,
        externalId: 'ns=1;s=A',
        name: 'A',
        address: 'ns=1;s=A',
        dataType: 'Boolean',
      }),
    ).expect(400);
    const tag = (
      await as(
        'edita',
        http().post('/api/tags').send({
          projectId: ids.projectA,
          datasourceId: ids.dsA,
          externalId: 'ns=1;s=A',
          name: 'A',
          address: 'ns=1;s=A',
          dataType: 'Boolean',
        }),
      ).expect(201)
    ).body as { id: string };
    await as(
      'edita',
      http().patch(`/api/tags/${tag.id}`).send({ datasourceId: ids.dsB }),
    ).expect(400);
    // The database refuses it too (composite foreign key).
    await expect(
      prisma.tag.create({
        data: {
          projectId: ids.projectA,
          datasourceId: ids.dsB,
          externalId: 'ns=1;s=B',
          name: 'B',
          address: 'ns=1;s=B',
          dataType: 'Boolean',
        },
      }),
    ).rejects.toThrow();
    // Filtering project A's tag list by B's connection finds nothing.
    const page = (
      await as(
        'edita',
        http().get(`/api/projects/${ids.projectA}/tags/page`).query({
          datasourceId: ids.dsB,
        }),
      ).expect(200)
    ).body as { items: unknown[]; total: number };
    expect(page.total).toBe(0);
  });

  it('resolves a legacy shared id only inside the project that owns the alias', async () => {
    const legacy = randomUUID();
    await prisma.datasourceLegacyId.create({
      data: { projectId: ids.projectA, legacyId: legacy, datasourceId: ids.dsA },
    });
    const pageA = (
      await as(
        'edita',
        http()
          .get(`/api/projects/${ids.projectA}/tags/page`)
          .query({ datasourceId: legacy }),
      ).expect(200)
    ).body as { total: number };
    expect(pageA.total).toBe(1);
    const pageB = (
      await as(
        'editb',
        http()
          .get(`/api/projects/${ids.projectB}/tags/page`)
          .query({ datasourceId: legacy }),
      ).expect(200)
    ).body as { total: number };
    expect(pageB.total).toBe(0);
  });

  it('deletes the project connections with the project, leaving other projects intact', async () => {
    await as('admin', http().delete(`/api/projects/${ids.projectA}`)).expect(200);
    expect(
      await prisma.datasource.count({ where: { id: ids.dsA } }),
    ).toBe(0);
    expect(
      await prisma.tag.count({ where: { projectId: ids.projectA } }),
    ).toBe(0);
    expect(
      await prisma.datasource.count({ where: { id: ids.dsB } }),
    ).toBe(1);
    ids.projectA = '';
  });
});
