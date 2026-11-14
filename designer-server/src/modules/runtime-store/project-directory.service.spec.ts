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
});
