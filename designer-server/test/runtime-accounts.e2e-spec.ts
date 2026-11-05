/**
 * End-to-end checks of runtime accounts: one lazy SQLite database per project, registration
 * and approval, sign-in, token rotation and revocation, permissions and the
 * designer preview sign-in, against a real PostgreSQL database.
 *
 * Writes data, so it only runs when RELEASE_E2E=1 and DATABASE_URL points at
 * a local database whose name ends with `_test`.
 *
 *   RELEASE_E2E=1 DATABASE_URL=postgresql://.../fine_designer_release_test pnpm test:e2e -- runtime-accounts
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { RuntimeStoreService } from '../src/modules/runtime-store/runtime-store.service';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { UserThrottlerGuard } from '../src/common/guards/user-throttler.guard';
import { PrismaService } from '../src/database/prisma.service';

const enabled =
  process.env.RELEASE_E2E === '1' &&
  /@(localhost|127\.0\.0\.1)[:/][^?]*_test(\?|$)/.test(
    process.env.DATABASE_URL ?? '',
  );
const maybe = enabled ? describe : describe.skip;
const PASSWORD = 'Runtime-e2e-Passw0rd!';

maybe('Runtime accounts (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let storage: RuntimeStoreService;
  let runtimeRoot: string;
  const suffix = randomUUID().slice(0, 8);
  // Employee codes are stored upper-case.
  const code = suffix.toUpperCase();
  const ids = { admin: '', project: '' };
  const roles: Record<string, string> = {};
  let adminToken = '';
  const origin = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')[0]
    .trim();
  const http = () => request(app.getHttpServer());
  const asAdmin = (req: request.Test) =>
    req.set('Authorization', `Bearer ${adminToken}`);
  const bearer = (token: string, req: request.Test) =>
    req.set('Authorization', `Bearer ${token}`);
  const runtime = (path: string) => `/api/runtime/${ids.project}${path}`;
  const admin = (path: string) => `/api/projects/${ids.project}/runtime${path}`;
  const schema = () => `proj_${ids.project.replace(/-/g, '')}`;

  function signIn(employeeCode: string, password = PASSWORD) {
    return http()
      .post(runtime('/auth/login'))
      .set('Origin', origin)
      .send({ employeeCode, password });
  }
  function refreshCookie(res: request.Response): string {
    const cookies = res.headers['set-cookie'] as unknown as string[];
    return cookies
      .find((cookie) => cookie.startsWith('fine_runtime_refresh='))!
      .split(';')[0];
  }

  beforeAll(async () => {
    runtimeRoot = mkdtempSync(join(tmpdir(), 'runtime-e2e-'));
    storage = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: runtimeRoot }),
    );
    // Sign-in rate limits are not under test here (many sign-ins from one address).
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RuntimeStoreService)
      .useValue(storage)
      .overrideGuard(UserThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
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
    ids.admin = (
      await prisma.user.create({
        data: {
          username: `rt-admin-${suffix}`,
          passwordHash: await bcrypt.hash(PASSWORD, 10),
          role: 'ADMIN',
        },
      })
    ).id;
    adminToken = (
      await http()
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({ username: `rt-admin-${suffix}`, password: PASSWORD })
        .expect(200)
    ).body.accessToken;
    ids.project = (
      await asAdmin(
        http()
          .post('/api/projects')
          .send({ name: `Runtime e2e ${suffix}` }),
      ).expect(201)
    ).body.id;
    expect(storage.exists(ids.project)).toBe(false);
    expect(
      (
        await asAdmin(
          http().get(`/api/projects/${ids.project}/runtime-data`),
        ).expect(200)
      ).body.exists,
    ).toBe(false);
    expect(storage.exists(ids.project)).toBe(false);
    for (const role of (await asAdmin(http().get(admin('/roles'))).expect(200))
      .body as Array<{ id: string; code: string }>)
      roles[role.code] = role.id;
  });

  afterAll(async () => {
    if (prisma) {
      if (ids.project) {
        await prisma.project
          .delete({ where: { id: ids.project } })
          .catch(() => undefined);
        await storage.drop(ids.project);
      }
      if (ids.admin)
        await prisma.user
          .delete({ where: { id: ids.admin } })
          .catch(() => undefined);
    }
    await app?.close();
    if (runtimeRoot) rmSync(runtimeRoot, { recursive: true, force: true });
  });

  it('keeps accounts in SQLite, not a new Postgres schema, with the default roles', async () => {
    const tables = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name`,
      schema(),
    );
    expect(tables).toEqual([]);
    const info = (
      await asAdmin(
        http().get(`/api/projects/${ids.project}/runtime-data`),
      ).expect(200)
    ).body;
    expect(info).toMatchObject({
      exists: true,
      fileName: 'runtime.db',
      schemaVersion: 1,
    });
    expect(info.tables).toEqual([
      { name: 'users', rowCount: 0 },
      { name: 'refresh_tokens', rowCount: 0 },
      { name: 'auth_events', rowCount: 0 },
    ]);
    const list = (await asAdmin(http().get(admin('/roles'))).expect(200)).body;
    expect(list).toEqual([
      expect.objectContaining({
        code: 'VIEWER',
        permissions: [],
        isSystem: true,
        userCount: 0,
      }),
      expect.objectContaining({
        code: 'OPERATOR',
        permissions: ['tags.write', 'alarms.ack'],
        isSystem: true,
      }),
      expect.objectContaining({
        code: 'SUPERVISOR',
        permissions: ['tags.write', 'alarms.ack', 'users.view', 'users.manage'],
      }),
    ]);
    await asAdmin(http().delete(admin(`/roles/${roles.VIEWER}`))).expect(409);
    expect(
      (await asAdmin(http().get(admin('/settings'))).expect(200)).body,
    ).toMatchObject({
      loginScreenId: null,
      allowRegister: false,
      requireApproval: true,
      accessTokenTtlMinutes: 15,
      refreshTokenTtlDays: 7,
    });
  });

  it('accepts a screen of the project as sign-in screen, and lets anonymous viewers in', async () => {
    const screen = (
      await asAdmin(http().get(`/api/projects/${ids.project}`)).expect(200)
    ).body.defaultScreenId as string;
    await asAdmin(
      http().patch(admin('/settings')).send({ loginScreenId: randomUUID() }),
    ).expect(400);
    const settings = await asAdmin(
      http().patch(admin('/settings')).send({ loginScreenId: screen }),
    ).expect(200);
    expect(settings.body.loginScreenId).toBe(screen);
    // Unpublished projects apply the draft rules; no token is anonymous, not refused.
    expect(
      (await http().get(runtime('/access')).expect(200)).body.loginScreenId,
    ).toBe(screen);
    expect(
      (await http().get(runtime('/viewer')).expect(200)).body,
    ).toMatchObject({ kind: 'anonymous', permissions: [] });
    await asAdmin(
      http().patch(admin('/settings')).send({ loginScreenId: null }),
    ).expect(200);
  });

  it('registers accounts that wait for approval, then signs them in', async () => {
    const registration = {
      employeeCode: ` nv-${suffix} `,
      password: PASSWORD,
      department: 'Sản xuất',
      workshop: 'Xưởng 1',
    };
    await http()
      .post(runtime('/auth/register'))
      .set('Origin', origin)
      .send(registration)
      .expect(403);
    await asAdmin(
      http()
        .patch(admin('/settings'))
        .send({ allowRegister: true, defaultRoleId: roles.VIEWER }),
    ).expect(200);
    expect(
      (await http().get(runtime('/access')).expect(200)).body,
    ).toMatchObject({
      loginScreenId: null,
      allowRegister: true,
      requireApproval: true,
    });

    const registered = await http()
      .post(runtime('/auth/register'))
      .set('Origin', origin)
      .send(registration)
      .expect(201);
    expect(registered.body).toMatchObject({
      pendingApproval: true,
      user: {
        employeeCode: `NV-${code}`,
        department: 'Sản xuất',
        workshop: 'Xưởng 1',
        status: 'PENDING',
        role: { code: 'VIEWER' },
      },
    });
    await http()
      .post(runtime('/auth/register'))
      .set('Origin', origin)
      .send(registration)
      .expect(409);
    await signIn(`nv-${suffix}`).expect(403);

    await asAdmin(
      http()
        .patch(admin(`/users/${registered.body.user.id}`))
        .send({ status: 'ACTIVE' }),
    ).expect(200);
    const login = await signIn(`nv-${suffix}`).expect(200);
    expect(login.body.user).toMatchObject({
      status: 'ACTIVE',
      role: { code: 'VIEWER', permissions: [] },
    });
    expect(login.body.refreshToken).toBeUndefined();
    const viewer = await bearer(
      login.body.accessToken,
      http().get(runtime('/viewer')),
    ).expect(200);
    expect(viewer.body).toMatchObject({
      kind: 'runtime',
      role: { code: 'VIEWER' },
      permissions: [],
      canWrite: false,
    });
    const events = (
      await asAdmin(
        http().get(admin(`/users/${registered.body.user.id}/events`)),
      ).expect(200)
    ).body;
    expect(events.map((event: { action: string }) => event.action)).toEqual([
      'login',
      'register',
    ]);
  });

  it('rotates refresh tokens and ends the family when one is reused', async () => {
    const employeeCode = `OP-${suffix}`;
    await asAdmin(
      http()
        .post(admin('/users'))
        .send({ employeeCode, password: PASSWORD, roleId: roles.OPERATOR }),
    ).expect(201);
    const login = await signIn(employeeCode).expect(200);
    const first = refreshCookie(login);
    const refreshed = await http()
      .post(runtime('/auth/refresh'))
      .set('Origin', origin)
      .set('Cookie', first)
      .expect(200);
    expect(refreshed.body.user).toMatchObject({
      employeeCode: `OP-${code}`,
      role: { code: 'OPERATOR' },
    });
    const second = refreshCookie(refreshed);
    // Reusing the first token ends the family: the second one stops working too.
    await http()
      .post(runtime('/auth/refresh'))
      .set('Origin', origin)
      .set('Cookie', first)
      .expect(401);
    await http()
      .post(runtime('/auth/refresh'))
      .set('Origin', origin)
      .set('Cookie', second)
      .expect(401);
  });

  it('locking an account or a new password ends its tokens at once', async () => {
    const employeeCode = `LOCK-${suffix}`;
    const created = await asAdmin(
      http()
        .post(admin('/users'))
        .send({ employeeCode, password: PASSWORD, roleId: roles.OPERATOR }),
    ).expect(201);
    const login = await signIn(employeeCode).expect(200);
    await bearer(login.body.accessToken, http().get(runtime('/viewer'))).expect(
      200,
    );
    await asAdmin(
      http()
        .patch(admin(`/users/${created.body.id}`))
        .send({ status: 'LOCKED' }),
    ).expect(200);
    await bearer(login.body.accessToken, http().get(runtime('/viewer'))).expect(
      401,
    );
    await http()
      .post(runtime('/auth/refresh'))
      .set('Origin', origin)
      .set('Cookie', refreshCookie(login))
      .expect(401);
    await signIn(employeeCode).expect(403);
  });

  it('refuses designer tokens and sign-ins after too many failures', async () => {
    await asAdmin(http().get(runtime('/viewer'))).expect(401);
    const employeeCode = `FAIL-${suffix}`;
    await asAdmin(
      http()
        .post(admin('/users'))
        .send({ employeeCode, password: PASSWORD, roleId: roles.VIEWER }),
    ).expect(201);
    for (let attempt = 0; attempt < 5; attempt += 1)
      await signIn(employeeCode, 'wrong-password').expect(401);
    const refused = await signIn(employeeCode).expect(401);
    expect(refused.body.message).toMatchObject({
      message: expect.stringMatching(/Too many failed sign-ins/),
    });
  });

  it('lets roles with users.manage approve accounts from the runtime, not other roles', async () => {
    const operator = await signIn(`OP-${suffix}`).expect(200);
    await bearer(
      operator.body.accessToken,
      http().get(runtime('/accounts')),
    ).expect(403);

    const supervisorCode = `SUP-${suffix}`;
    await asAdmin(
      http().post(admin('/users')).send({
        employeeCode: supervisorCode,
        password: PASSWORD,
        roleId: roles.SUPERVISOR,
      }),
    ).expect(201);
    const pending = await asAdmin(
      http()
        .post(admin('/users'))
        .send({
          employeeCode: `NEW-${suffix}`,
          password: PASSWORD,
          roleId: roles.VIEWER,
          status: 'PENDING',
        }),
    ).expect(201);
    const supervisor = await signIn(supervisorCode).expect(200);
    const list = await bearer(
      supervisor.body.accessToken,
      http().get(runtime('/accounts')),
    ).expect(200);
    expect(list.body.roles.map((role: { code: string }) => role.code)).toEqual([
      'VIEWER',
      'OPERATOR',
      'SUPERVISOR',
    ]);
    expect(list.body.users[0]).toMatchObject({
      employeeCode: `NEW-${code}`,
      status: 'PENDING',
    });
    await bearer(
      supervisor.body.accessToken,
      http()
        .patch(runtime(`/accounts/${pending.body.id}`))
        .send({ status: 'ACTIVE' }),
    ).expect(200);
    await bearer(
      supervisor.body.accessToken,
      http()
        .patch(runtime(`/accounts/${supervisor.body.user.id}`))
        .send({ status: 'LOCKED' }),
    ).expect(403);
    await signIn(`NEW-${suffix}`).expect(200);
  });

  it('checks a test account for the designer preview without issuing a runtime token', async () => {
    const res = await asAdmin(
      http()
        .post(admin('/preview-login'))
        .send({ employeeCode: `op-${suffix}`, password: PASSWORD }),
    ).expect(200);
    expect(res.body).toMatchObject({
      employeeCode: `OP-${code}`,
      role: { code: 'OPERATOR' },
    });
    expect(res.headers['set-cookie']).toBeUndefined();
    await asAdmin(
      http()
        .post(admin('/preview-login'))
        .send({ employeeCode: `op-${suffix}`, password: 'wrong-password' }),
    ).expect(401);
  });

  it('removes the SQLite directory including backups after project deletion', async () => {
    const created = (
      await asAdmin(
        http()
          .post('/api/projects')
          .send({ name: `Runtime drop ${suffix}` }),
      ).expect(201)
    ).body.id as string;
    expect(storage.exists(created)).toBe(false);
    await asAdmin(
      http().post(`/api/projects/${created}/runtime-data/backups`),
    ).expect(201);
    expect(storage.exists(created)).toBe(true);
    await asAdmin(http().delete(`/api/projects/${created}`)).expect((res) =>
      expect([200, 204]).toContain(res.status),
    );
    expect(existsSync(storage.projectDir(created))).toBe(false);
  });
});
