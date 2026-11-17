import { ConfigService } from '@nestjs/config';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuntimeStoreService } from './runtime-store.service';
import { ProjectDirectoryService } from './project-directory.service';

const A = '10000000-0000-4000-8000-000000000001';
const B = '10000000-0000-4000-8000-000000000002';
describe('project directory in project-owned SQLite', () => {
  let root: string;
  let store: RuntimeStoreService;
  let directory: ProjectDirectoryService;
  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'project-directory-'));
    store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    directory = new ProjectDirectoryService(store);
    await directory.initialize(A);
    await directory.initialize(B);
  });
  afterEach(async () => {
    await store.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });
  it('persists hierarchy, timestamps, and parameterized names across reopen', async () => {
    const workshop = await directory.call(A, 'createWorkshop', {
      name: "  X1'; DROP TABLE projects;--  ",
    });
    const id = (workshop as Record<string, unknown>).id;
    await directory.call(A, 'createProject', {
      workshopId: id,
      name: 'Furnace',
      description: 'W1',
      runtimeUrl: 'https://plant.local/runtime/x1',
    });
    await store.onApplicationShutdown();
    await directory.initialize(A);
    const result = await directory.call(A, 'list', {});
    expect(result).toEqual([
      expect.objectContaining({
        id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        projects: [
          expect.objectContaining({ name: 'Furnace', workshop_id: id }),
        ],
      }),
    ]);
    expect(await directory.call(B, 'list', {})).toEqual([]);
  });
  it('rejects empty and duplicate names and cross-project workshop ids', async () => {
    await expect(
      directory.call(A, 'createWorkshop', { name: ' ' }),
    ).rejects.toThrow('required');
    const workshop = await directory.call(A, 'createWorkshop', { name: 'X1' });
    await expect(
      directory.call(A, 'createWorkshop', { name: 'x1' }),
    ).rejects.toThrow('already exists');
    await expect(
      directory.call(B, 'createProject', {
        workshopId: (workshop as Record<string, unknown>).id,
        name: 'Machine',
        runtimeUrl: 'https://plant.local',
      }),
    ).rejects.toThrow('Workshop not found');
  });
  it('rejects dangerous URLs and never executes arbitrary operations', async () => {
    const workshop = await directory.call(A, 'createWorkshop', { name: 'X1' });
    for (const runtimeUrl of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'https://user:password@plant.local',
    ])
      await expect(
        directory.call(A, 'createProject', {
          workshopId: (workshop as Record<string, unknown>).id,
          name: 'P1',
          runtimeUrl,
        }),
      ).rejects.toThrow('HTTP(S)');
    await expect(directory.call(A, 'DROP TABLE projects', {})).rejects.toThrow(
      'Unknown',
    );
  });
  it('tracks edits and protects parent references', async () => {
    const workshop = await directory.call(A, 'createWorkshop', { name: 'X1' });
    const id = String((workshop as Record<string, unknown>).id);
    await directory.call(A, 'createProject', {
      workshopId: id,
      name: 'P1',
      runtimeUrl: 'http://plant.local',
    });
    await store.withDatabase(A, (db) => {
      db.prepare("UPDATE workshops SET updated_at='old' WHERE id=?").run(id);
      db.prepare("UPDATE workshops SET name='New workshop' WHERE id=?").run(id);
      expect(
        db.prepare('SELECT updated_at FROM workshops WHERE id=?').get(id)!
          .updated_at,
      ).not.toBe('old');
      expect(() =>
        db.prepare('DELETE FROM workshops WHERE id=?').run(id),
      ).toThrow();
    });
  });
  it('deletes projects, and workshops together with their projects', async () => {
    const x1 = await directory.call(A, 'createWorkshop', { name: 'X1' });
    const x2 = await directory.call(A, 'createWorkshop', { name: 'X2' });
    const x1Id = String((x1 as Record<string, unknown>).id);
    const x2Id = String((x2 as Record<string, unknown>).id);
    const project = (vars: Record<string, unknown>) =>
      directory.call(A, 'createProject', {
        runtimeUrl: 'http://plant.local',
        ...vars,
      }) as Promise<Record<string, unknown>>;
    const p1 = await project({ workshopId: x1Id, name: 'P1' });
    await project({ workshopId: x1Id, name: 'P2' });
    const p3 = await project({ workshopId: x2Id, name: 'P3' });
    await directory.call(A, 'deleteProject', { id: p1.id });
    await expect(
      directory.call(A, 'deleteProject', { id: p1.id }),
    ).rejects.toThrow('Project not found');
    await expect(
      directory.call(B, 'deleteWorkshop', { id: x1Id }),
    ).rejects.toThrow('Workshop not found');
    expect(await directory.call(A, 'deleteWorkshop', { id: x1Id })).toEqual({
      id: x1Id,
      deletedProjects: 1,
    });
    expect(await directory.call(A, 'list', {})).toEqual([
      expect.objectContaining({
        id: x2Id,
        projects: [expect.objectContaining({ id: p3.id })],
      }),
    ]);
    await expect(directory.call(A, 'deleteProject', {})).rejects.toThrow(
      'required',
    );
  });
  it('keeps an optional workshop link and adds the column to older directories', async () => {
    await store.withDatabase(B, (db) => {
      db.exec('DROP TABLE projects; DROP TABLE workshops;');
      db.exec(
        'CREATE TABLE workshops (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT, updated_at TEXT); ' +
          'CREATE TABLE projects (id TEXT PRIMARY KEY, workshop_id TEXT, name TEXT, description TEXT, runtime_url TEXT, created_at TEXT, updated_at TEXT);',
      );
    });
    const plain = await directory.call(B, 'createWorkshop', { name: 'X1' });
    expect(plain).toMatchObject({ name: 'X1', runtime_url: '' });
    const linked = await directory.call(A, 'createWorkshop', {
      name: 'X9',
      runtimeUrl: 'http://localhost:9001/screen',
    });
    expect(linked).toMatchObject({ runtime_url: 'http://localhost:9001/screen' });
    await expect(
      directory.call(A, 'createWorkshop', {
        name: 'X10',
        runtimeUrl: 'javascript:alert(1)',
      }),
    ).rejects.toThrow('HTTP(S)');
  });
  it('reports which saved links answer, without taking URLs from the caller', async () => {
    const x9 = await directory.call(A, 'createWorkshop', {
      name: 'X9',
      runtimeUrl: 'http://up.local/x9',
    });
    await directory.call(A, 'createProject', {
      workshopId: (x9 as Record<string, unknown>).id,
      name: 'P1',
      runtimeUrl: 'http://down.local/p1',
    });
    const asked: string[] = [];
    directory.fetcher = (async (url: string) => {
      asked.push(url);
      if (url.includes('down')) throw new Error('ECONNREFUSED');
      return new Response('ok', { status: 200 });
    }) as typeof fetch;
    expect(
      await directory.call(A, 'linkStatus', { url: 'http://evil.local' }),
    ).toEqual({
      'http://up.local/x9': 'up',
      'http://down.local/p1': 'down',
    });
    expect(asked.sort()).toEqual(['http://down.local/p1', 'http://up.local/x9']);
  });
  it('renames workshops and edits project name and link', async () => {
    const x1 = (await directory.call(A, 'createWorkshop', { name: 'X1' })) as Record<string, unknown>;
    await directory.call(A, 'createWorkshop', { name: 'X2' });
    const p1 = (await directory.call(A, 'createProject', {
      workshopId: x1.id,
      name: 'P1',
      runtimeUrl: 'http://plant.local/p1',
    })) as Record<string, unknown>;
    expect(
      await directory.call(A, 'updateWorkshop', { id: x1.id, name: 'Xưởng 1' }),
    ).toMatchObject({ id: x1.id, name: 'Xưởng 1' });
    await expect(
      directory.call(A, 'updateWorkshop', { id: x1.id, name: 'x2' }),
    ).rejects.toThrow('already exists');
    expect(
      await directory.call(A, 'updateProject', {
        id: p1.id,
        name: 'Sandcore',
        runtimeUrl: 'http://localhost:9003/',
      }),
    ).toMatchObject({ name: 'Sandcore', runtime_url: 'http://localhost:9003/' });
    await expect(
      directory.call(A, 'updateProject', {
        id: p1.id,
        name: 'Sandcore',
        runtimeUrl: 'javascript:alert(1)',
      }),
    ).rejects.toThrow('HTTP(S)');
    await expect(
      directory.call(B, 'updateProject', {
        id: p1.id,
        name: 'X',
        runtimeUrl: 'http://plant.local',
      }),
    ).rejects.toThrow('Project not found');
  });
});
